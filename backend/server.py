from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, UploadFile, File, Query
from fastapi.responses import Response
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import PyMongoError
import os
import logging
import uuid
import bcrypt
import jwt
import httpx
import requests
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
JWT_SECRET = os.environ['JWT_SECRET']
APP_NAME = os.environ['APP_NAME']
EMERGENT_KEY = os.environ.get('EMERGENT_LLM_KEY')
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"

app = FastAPI()
logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}

api = APIRouter(prefix="/api")
NOP = {"_id": 0}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def new_id():
    return uuid.uuid4().hex


# ---------------- Object storage ----------------
storage_key = None


def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    r.raise_for_status()
    storage_key = r.json()["storage_key"]
    return storage_key


def put_object(path, data, content_type):
    key = init_storage()
    r = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key, "Content-Type": content_type}, data=data, timeout=120)
    r.raise_for_status()
    return r.json()


def get_object(path):
    key = init_storage()
    r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")


# ---------------- Auth ----------------
def hash_pw(p):
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def check_pw(p, h):
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


def make_token(user_id):
    return jwt.encode({"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7)}, JWT_SECRET, algorithm="HS256")


async def user_from_token(token: str):
    try:
        uid = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])["sub"]
    except Exception:
        raise HTTPException(401, "Sessão inválida")
    user = await db.users.find_one({"id": uid}, NOP)
    if not user or not user.get("active", True):
        raise HTTPException(401, "Sessão inválida")
    return user


async def current_user(request: Request):
    h = request.headers.get("Authorization", "")
    if not h.startswith("Bearer "):
        raise HTTPException(401, "Não autenticado")
    return await user_from_token(h[7:])


async def editor(user=Depends(current_user)):
    if user["role"] not in ("admin", "manager"):
        raise HTTPException(403, "Apenas admin/gerente")
    return user


async def admin_only(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Apenas administrador")
    return user


def public_user(u):
    return {k: u.get(k) for k in ("id", "email", "name", "role", "company_id", "picture")} | {"pending": not u.get("password_hash") and not u.get("google")}


async def auth_response(user):
    company = await db.companies.find_one({"id": user["company_id"]}, NOP)
    return {"token": make_token(user["id"]), "user": public_user(user), "company": company}


class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    company_name: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class SessionIn(BaseModel):
    session_id: str


@api.post("/auth/register")
async def register(body: RegisterIn):
    """Create company (admin) or activate an invited collaborator account."""
    email = body.email.lower()
    if len(body.password) < 6:
        raise HTTPException(400, "Senha deve ter ao menos 6 caracteres")
    existing = await db.users.find_one({"email": email}, NOP)
    if existing:
        if existing.get("password_hash"):
            raise HTTPException(409, "E-mail já cadastrado. Faça login.")
        await db.users.update_one({"id": existing["id"]}, {"$set": {"password_hash": hash_pw(body.password), "name": body.name or existing.get("name")}})
        return await auth_response(await db.users.find_one({"id": existing["id"]}, NOP))
    if not body.company_name:
        raise HTTPException(400, "E-mail não convidado. Informe o nome da empresa para criar uma conta.")
    company = {"id": new_id(), "name": body.company_name, "created_at": now_iso()}
    await db.companies.insert_one(dict(company))
    user = {"id": new_id(), "email": email, "name": body.name, "role": "admin", "company_id": company["id"],
            "password_hash": hash_pw(body.password), "active": True, "created_at": now_iso()}
    await db.users.insert_one(dict(user))
    return await auth_response(user)


@api.post("/auth/login")
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()}, NOP)
    if not user or not user.get("password_hash") or not check_pw(body.password, user["password_hash"]):
        raise HTTPException(401, "E-mail ou senha inválidos")
    return await auth_response(user)


@api.post("/auth/session")
async def google_session(body: SessionIn):
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data", headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Sessão Google inválida")
    data = r.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email}, NOP)
    if user:
        await db.users.update_one({"id": user["id"]}, {"$set": {"google": True, "picture": data.get("picture"), "name": user.get("name") or data.get("name")}})
        user = await db.users.find_one({"id": user["id"]}, NOP)
    else:
        company = {"id": new_id(), "name": f"Empresa de {data.get('name') or email}", "created_at": now_iso()}
        await db.companies.insert_one(dict(company))
        user = {"id": new_id(), "email": email, "name": data.get("name") or email, "role": "admin", "company_id": company["id"],
                "google": True, "picture": data.get("picture"), "active": True, "created_at": now_iso()}
        await db.users.insert_one(dict(user))
    return await auth_response(user)


@api.get("/auth/me")
async def me(user=Depends(current_user)):
    company = await db.companies.find_one({"id": user["company_id"]}, NOP)
    return {"user": public_user(user), "company": company}


class CompanyIn(BaseModel):
    name: str


@api.put("/company")
async def rename_company(body: CompanyIn, user=Depends(admin_only)):
    await db.companies.update_one({"id": user["company_id"]}, {"$set": {"name": body.name}})
    return await db.companies.find_one({"id": user["company_id"]}, NOP)


# ---------------- Members ----------------
class MemberIn(BaseModel):
    email: EmailStr
    name: str = ""
    role: str = "collaborator"


class RoleIn(BaseModel):
    role: str


ROLES = {"admin", "manager", "collaborator"}


@api.get("/members")
async def members(user=Depends(current_user)):
    docs = await db.users.find({"company_id": user["company_id"], "active": True}, NOP).sort("name", 1).to_list(500)
    return [public_user(d) for d in docs]


@api.post("/members")
async def add_member(body: MemberIn, user=Depends(admin_only)):
    if body.role not in ROLES:
        raise HTTPException(422, "Função inválida")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "Este e-mail já pertence a uma conta")
    m = {"id": new_id(), "email": email, "name": body.name or email.split("@")[0], "role": body.role,
         "company_id": user["company_id"], "active": True, "created_at": now_iso()}
    await db.users.insert_one(dict(m))
    return public_user(m)


@api.put("/members/{mid}")
async def set_role(mid: str, body: RoleIn, user=Depends(admin_only)):
    if body.role not in ROLES:
        raise HTTPException(422, "Função inválida")
    if mid == user["id"]:
        raise HTTPException(400, "Você não pode alterar sua própria função")
    r = await db.users.update_one({"id": mid, "company_id": user["company_id"]}, {"$set": {"role": body.role}})
    if not r.matched_count:
        raise HTTPException(404, "Membro não encontrado")
    return {"ok": True}


@api.delete("/members/{mid}")
async def remove_member(mid: str, user=Depends(admin_only)):
    if mid == user["id"]:
        raise HTTPException(400, "Você não pode remover a si mesmo")
    await db.users.delete_one({"id": mid, "company_id": user["company_id"]})
    return {"ok": True}


# ---------------- Uploads ----------------
@api.post("/upload")
async def upload(file: UploadFile = File(...), user=Depends(current_user)):
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(413, "Arquivo maior que 25MB")
    ext = (file.filename or "file").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "bin"
    path = f"{APP_NAME}/uploads/{user['company_id']}/{new_id()}.{ext}"
    try:
        res = await run_in_threadpool(put_object, path, data, file.content_type or "application/octet-stream")
    except requests.HTTPError as e:
        if e.response is not None and e.response.status_code == 402:
            raise HTTPException(402, "Sem créditos de armazenamento")
        raise HTTPException(502, "Falha no upload")
    doc = {"id": new_id(), "path": res["path"], "company_id": user["company_id"], "name": file.filename,
           "mime": file.content_type, "size": len(data), "created_at": now_iso()}
    await db.files.insert_one(dict(doc))
    return {"path": doc["path"], "name": doc["name"], "mime": doc["mime"]}


@api.get("/files/{path:path}")
async def download(path: str, request: Request, token: Optional[str] = Query(None)):
    h = request.headers.get("Authorization", "")
    user = await user_from_token(h[7:] if h.startswith("Bearer ") else (token or ""))
    rec = await db.files.find_one({"path": path, "company_id": user["company_id"]}, NOP)
    if not rec:
        raise HTTPException(404, "Arquivo não encontrado")
    data, ctype = await run_in_threadpool(get_object, path)
    return Response(content=data, media_type=rec.get("mime") or ctype,
                    headers={"Content-Disposition": f'inline; filename="{rec.get("name") or "arquivo"}"', "Cache-Control": "private, max-age=86400"})


# ---------------- Equipment ----------------
class CaseItemIn(BaseModel):
    equipment_id: str
    quantity: int = Field(default=1, ge=1)
class EquipmentIn(BaseModel):
    name: str
    category: str = "audio"
    quantity: int = 1
    brand: str = ""
    model: str = ""
    serial: str = ""
    location: str = ""
    notes: str = ""
    photo_path: Optional[str] = None
    is_case: bool = False
    case_items: List[CaseItemIn] = []


async def maintenance_counts(company_id):
    out = {}
    async for m in db.maintenance.find({"company_id": company_id, "status": "open"}, NOP):
        out[m["equipment_id"]] = out.get(m["equipment_id"], 0) + m.get("quantity", 1)
    return out


@api.get("/equipment")
async def list_equipment(user=Depends(current_user)):
    docs = await db.equipment.find({"company_id": user["company_id"]}, NOP).sort("name", 1).to_list(2000)
    mc = await maintenance_counts(user["company_id"])
    for d in docs:
        d["in_maintenance"] = mc.get(d["id"], 0)
    return docs


@api.get("/equipment/{eid}")
async def get_equipment(eid: str, user=Depends(current_user)):
    d = await db.equipment.find_one({"id": eid, "company_id": user["company_id"]}, NOP)
    if not d:
        raise HTTPException(404, "Equipamento não encontrado")
    d["in_maintenance"] = (await maintenance_counts(user["company_id"])).get(eid, 0)
    d["maintenance"] = await db.maintenance.find({"equipment_id": eid}, NOP).sort("created_at", -1).to_list(50)
    d["events"] = await db.events.find({"company_id": user["company_id"], "items.equipment_id": eid, "end": {"$gte": now_iso()}},
                                       {"_id": 0, "id": 1, "name": 1, "start": 1, "end": 1}).sort("start", 1).to_list(50)
    return d

async def validate_case_items(body: EquipmentIn, company_id: str, current_id: Optional[str] = None):
    if not body.is_case:
        if body.case_items:
            raise HTTPException(400, "Somente cases podem conter equipamentos")
        return

    seen = set()

    for item in body.case_items:
        if item.equipment_id in seen:
            raise HTTPException(400, "Equipamento duplicado no case")

        seen.add(item.equipment_id)

        if item.equipment_id == current_id:
            raise HTTPException(400, "Um case não pode conter a si mesmo")

        equipment = await db.equipment.find_one(
            {
                "id": item.equipment_id,
                "company_id": company_id
            },
            NOP
        )

        if not equipment:
            raise HTTPException(400, "Equipamento não encontrado no estoque")

        if equipment.get("is_case", False):
            raise HTTPException(400, "Não é permitido colocar um case dentro de outro")
        total_in_cases = 0

        async for other_case in db.equipment.find(
            {
                "company_id": company_id,
                "is_case": True
            },
            NOP
        ):
            if other_case["id"] == current_id:
                continue

            for case_item in other_case.get("case_items", []):
                if case_item["equipment_id"] == item.equipment_id:
                    total_in_cases += (
                        case_item["quantity"] * other_case.get("quantity", 1)
                    )

        available = equipment.get("quantity", 0) - total_in_cases
        requested = item.quantity * body.quantity

        if requested > available:
            raise HTTPException(
                400,
                f"Estoque insuficiente para {equipment['name']}. "
                f"Disponível para cases: {max(available, 0)}. "
                f"Solicitado: {item.quantity}"
            )
@api.post("/equipment")
async def create_equipment(body: EquipmentIn, user=Depends(editor)):
    await validate_case_items(body, user["company_id"])
    d = body.model_dump() | {"id": new_id(), "company_id": user["company_id"], "created_at": now_iso()}
    await db.equipment.insert_one(dict(d))
    return d


@api.put("/equipment/{eid}")
async def update_equipment(eid: str, body: EquipmentIn, user=Depends(editor)):
    existing = await db.equipment.find_one(
        {"id": eid, "company_id": user["company_id"]},
        NOP
    )

    if not existing:
        raise HTTPException(404, "Equipamento não encontrado")

    fields_sent = body.model_fields_set

    if "is_case" not in fields_sent:
        body.is_case = existing.get("is_case", False)

    if "case_items" not in fields_sent:
        body.case_items = [CaseItemIn.model_validate(item) for item in existing.get("case_items", [])]
    if body.is_case and not existing.get("is_case", False):
        linked_case = await db.equipment.find_one(
            {
                "company_id": user["company_id"],
                "is_case": True,
                "case_items.equipment_id": eid,
            },
            NOP,
        )
        if linked_case:
            raise HTTPException(
                400,
                f"Não é possível transformar este equipamento em case. "
                f"Ele já pertence ao case: {linked_case['name']}."
            )

    await validate_case_items(body, user["company_id"], eid)
    if not body.is_case:
        allocated = 0

        async for case in db.equipment.find(
            {
                "company_id": user["company_id"],
                "is_case": True
            },
            NOP
        ):
            for item in case.get("case_items", []):
                if item["equipment_id"] == eid:
                    allocated += item["quantity"]

        if body.quantity < allocated:
            raise HTTPException(
                400,
                f"Não é possível reduzir o estoque para {body.quantity}. "
                f"Existem {allocated} unidades distribuídas entre cases."
            )
    await db.equipment.update_one({"id": eid, "company_id": user["company_id"]}, {"$set": body.model_dump()})
    return await db.equipment.find_one({"id": eid}, NOP)


@api.delete("/equipment/{eid}")
async def delete_equipment(eid: str, user=Depends(editor)):
    linked_case = await db.equipment.find_one(
        {
            "company_id": user["company_id"],
            "is_case": True,
            "case_items.equipment_id": eid
        },
        NOP
    )

    if linked_case:
        raise HTTPException(
            400,
            f"Não é possível excluir este equipamento. "
            f"Ele está vinculado ao case: {linked_case['name']}."
        )
    await db.equipment.delete_one({"id": eid, "company_id": user["company_id"]})
    return {"ok": True}


# ---------------- Events ----------------
class ItemIn(BaseModel):
    equipment_id: str
    quantity: int = 1


class FileRef(BaseModel):
    path: str
    name: Optional[str] = None
    mime: Optional[str] = None


class EventIn(BaseModel):
    name: str
    client: str = ""
    venue: str = ""
    start: str  # ISO
    end: str
    team: List[str] = []
    load_responsible: Optional[str] = None
    items: List[ItemIn] = []
    notes: str = ""
    rider: Optional[FileRef] = None


def overlaps(a, b):
    return a["start"] < b["end"] and b["start"] < a["end"]


async def compute_conflicts(company_id, events=None):
    """Calcula conflitos incluindo equipamentos internos dos cases."""
    all_events = await db.events.find(
        {"company_id": company_id}, NOP
    ).to_list(5000)

    eq = {
        e["id"]: e
        async for e in db.equipment.find(
            {"company_id": company_id}, NOP
        )
    }

    mc = await maintenance_counts(company_id)

    def expand_items(event):
        quantities = {}

        for item in event.get("items", []):
            equipment_id = item["equipment_id"]
            quantity = item["quantity"]

            equipment = eq.get(equipment_id)
            if not equipment:
                continue

            quantities[equipment_id] = (
                quantities.get(equipment_id, 0) + quantity
            )

            if equipment.get("is_case", False):
                snapshot = event.get("case_snapshots", {}).get(equipment_id)
                case_items = (
                    snapshot.get("case_items", [])
                    if snapshot is not None
                    else equipment.get("case_items", [])
                )

                for internal in case_items:
                    internal_id = internal["equipment_id"]
                    internal_quantity = internal["quantity"] * quantity

                    if internal_id not in eq:
                        continue

                    quantities[internal_id] = (
                        quantities.get(internal_id, 0)
                        + internal_quantity
                    )

        return quantities

    result = {}
    targets = events if events is not None else all_events

    for ev in targets:
        current_items = expand_items(ev)
        others = [
            other for other in all_events
            if other["id"] != ev["id"] and overlaps(ev, other)
        ]

        conflicts = []

        for equipment_id, own_quantity in current_items.items():
            equipment = eq[equipment_id]
            stock = (
                equipment.get("quantity", 1)
                - mc.get(equipment_id, 0)
            )

            used = own_quantity
            used_with = []

            for other in others:
                other_quantity = expand_items(other).get(
                    equipment_id, 0
                )

                if other_quantity:
                    used += other_quantity
                    used_with.append(other["name"])

            if used > stock:
                conflicts.append({
                    "equipment_id": equipment_id,
                    "name": equipment["name"],
                    "needed": used,
                    "available": max(stock, 0),
                    "with": used_with,
                })

        result[ev["id"]] = conflicts

    return result


@api.get("/events")
async def list_events(user=Depends(current_user)):
    evs = await db.events.find({"company_id": user["company_id"]}, NOP).sort("start", 1).to_list(5000)
    conf = await compute_conflicts(user["company_id"], evs)
    for e in evs:
        e["conflicts"] = conf.get(e["id"], [])
    return evs


@api.get("/events/{evid}")
async def get_event(evid: str, user=Depends(current_user)):
    ev = await db.events.find_one({"id": evid, "company_id": user["company_id"]}, NOP)
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    ev["conflicts"] = (await compute_conflicts(user["company_id"], [ev]))[ev["id"]]
    eq = {e["id"]: e async for e in db.equipment.find({"company_id": user["company_id"]}, NOP)}
    ev["items_detail"] = [{**it, "name": eq.get(it["equipment_id"], {}).get("name", "(removido)"),
                           "category": eq.get(it["equipment_id"], {}).get("category", "other")} for it in ev.get("items", [])]
    ev["checklists"] = await db.checklists.find({"event_id": evid}, {"_id": 0, "type": 1, "status": 1, "completed_at": 1, "completed_by_name": 1}).to_list(5)
    return ev


def norm_iso(s: str) -> str:
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(400, "Data inválida")
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).isoformat()


async def validate_event(body: EventIn):
    body.start, body.end = norm_iso(body.start), norm_iso(body.end)
    if body.end <= body.start:
        raise HTTPException(400, "Horário final deve ser após o início")


@api.post("/events")
async def create_event(body: EventIn, user=Depends(editor)):
    await validate_event(body)
    d = body.model_dump() | {"id": new_id(), "company_id": user["company_id"], "created_at": now_iso()}

    case_snapshots = {}

    for item in body.items:
        equipment = await db.equipment.find_one(
            {
                "id": item.equipment_id,
                "company_id": user["company_id"],
            },
            NOP,
        )

        if equipment and equipment.get("is_case", False):
            case_snapshots[item.equipment_id] = {
                "case_items": [
                    {
                        "equipment_id": internal["equipment_id"],
                        "quantity": internal["quantity"],
                    }
                    for internal in equipment.get("case_items", [])
                ]
            }

    d["case_snapshots"] = case_snapshots

    await db.events.insert_one(dict(d))
    d["conflicts"] = (await compute_conflicts(user["company_id"], [d]))[d["id"]]
    return d


@api.put("/events/{evid}")
async def update_event(evid: str, body: EventIn, user=Depends(editor)):
    await validate_event(body)

    existing = await db.events.find_one(
        {"id": evid, "company_id": user["company_id"]},
        NOP,
    )

    if not existing:
        raise HTTPException(404, "Evento não encontrado")

    old_snapshots = existing.get("case_snapshots", {})
    case_snapshots = {}

    for item in body.items:
        equipment = await db.equipment.find_one(
            {
                "id": item.equipment_id,
                "company_id": user["company_id"],
            },
            NOP,
        )

        if equipment and equipment.get("is_case", False):
            if item.equipment_id in old_snapshots:
                case_snapshots[item.equipment_id] = old_snapshots[
                    item.equipment_id
                ]
            else:
                case_snapshots[item.equipment_id] = {
                    "case_items": [
                        {
                            "equipment_id": internal["equipment_id"],
                            "quantity": internal["quantity"],
                        }
                        for internal in equipment.get("case_items", [])
                    ]
                }

    updates = body.model_dump()
    updates["case_snapshots"] = case_snapshots

    await db.events.update_one(
        {"id": evid, "company_id": user["company_id"]},
        {"$set": updates},
    )

    return await get_event(evid, user)


@api.delete("/events/{evid}")
async def delete_event(evid: str, user=Depends(editor)):
    await db.events.delete_one({"id": evid, "company_id": user["company_id"]})
    await db.checklists.delete_many({"event_id": evid})
    return {"ok": True}


class NotesIn(BaseModel):
    notes: str


@api.put("/events/{evid}/notes")
async def event_notes(evid: str, body: NotesIn, user=Depends(current_user)):
    await db.events.update_one({"id": evid, "company_id": user["company_id"]}, {"$set": {"notes": body.notes}})
    return {"ok": True}


# ---------------- Checklists ----------------
def calculate_missing_quantity(item):
    expected = item.get("quantity", 0)
    checked = item.get("checked_qty")
    if checked is None:
        return 0
    return max(0, expected - checked)


class CheckItemIn(BaseModel):
    equipment_id: str
    checked: bool = False
    checked_qty: Optional[int] = Field(default=None, ge=0)
    note: str = ""
    damaged: bool = False
    damaged_qty: int = 1


class ChecklistIn(BaseModel):
    items: List[CheckItemIn]
    finalize: bool = False


async def get_or_create_checklist(ev, ctype):
    cl = await db.checklists.find_one(
        {"event_id": ev["id"], "type": ctype}, NOP
    )

    eq = {
        e["id"]: e
        async for e in db.equipment.find(
            {"company_id": ev["company_id"]}, NOP
        )
    }

    if not cl:
        cl = {
            "id": new_id(),
            "event_id": ev["id"],
            "company_id": ev["company_id"],
            "type": ctype,
            "status": "open",
            "items": [],
            "created_at": now_iso(),
        }
        await db.checklists.insert_one(dict(cl))

    if cl.get("status") == "done":
        return cl

    existing = {
        item["equipment_id"]: item
        for item in cl.get("items", [])
    }

    quantities = {}

    for item in ev.get("items", []):
        equipment_id = item["equipment_id"]
        quantity = item["quantity"]

        quantities[equipment_id] = (
            quantities.get(equipment_id, 0) + quantity
        )

        snapshot = ev.get("case_snapshots", {}).get(equipment_id)

        if snapshot is not None:
            for internal in snapshot.get("case_items", []):
                internal_id = internal["equipment_id"]
                internal_quantity = internal["quantity"] * quantity

                quantities[internal_id] = (
                    quantities.get(internal_id, 0)
                    + internal_quantity
                )

    items = []

    for equipment_id, quantity in quantities.items():
        equipment = eq.get(equipment_id, {})
        base = existing.get(
            equipment_id,
            {
                "checked": False,
                "note": "",
                "damaged": False,
                "damaged_qty": 1,
            },
        )

        items.append({
            **base,
            "equipment_id": equipment_id,
            "quantity": quantity,
            "name": equipment.get("name", "(removido)"),
            "category": equipment.get("category", "other"),
        })

    for item in items:
        item["missing_qty"] = calculate_missing_quantity(item)

    cl["items"] = items
    return cl



async def can_check(user, ev):
    if user.get("company_id") != ev.get("company_id"):
        return False
    if user.get("role") in ("admin", "manager"):
        return True
    return ev.get("load_responsible") == user.get("id")


@api.get("/events/{evid}/checklist/{ctype}")
async def get_event_checklist(
    evid: str,
    ctype: str,
    user=Depends(current_user),
):
    if ctype not in ("out", "in"):
        raise HTTPException(400, "Tipo de checklist inválido")

    ev = await db.events.find_one(
        {"id": evid, "company_id": user["company_id"]},
        NOP,
    )

    if not ev:
        raise HTTPException(404, "Evento não encontrado")

    if not await can_check(user, ev):
        raise HTTPException(
            403,
            "Sem permissão para consultar este checklist",
        )

    return await get_or_create_checklist(ev, ctype)


@api.put("/events/{evid}/checklist/{ctype}")
async def save_checklist(evid: str, ctype: str, body: ChecklistIn, user=Depends(current_user)):
    if ctype not in ("out", "in"):
        raise HTTPException(400, "Tipo de checklist inválido")

    ev = await db.events.find_one({"id": evid, "company_id": user["company_id"]}, NOP)
    if not ev:
        raise HTTPException(404, "Evento não encontrado")
    if not await can_check(user, ev):
        raise HTTPException(403, "Apenas o responsável pela carga pode fazer o checklist")
    cl = await get_or_create_checklist(ev, ctype)
    if cl["status"] == "done":
        raise HTTPException(400, "Checklist já finalizado")
    checklist_items = {
        item["equipment_id"]: item
        for item in cl.get("items", [])
    }

    items = []
    seen = set()

    for submitted in body.items:
        data = submitted.model_dump()
        equipment_id = data["equipment_id"]

        if equipment_id not in checklist_items:
            raise HTTPException(
                400,
                "Equipamento não pertence ao checklist"
            )

        if equipment_id in seen:
            raise HTTPException(
                400,
                "Equipamento duplicado no checklist"
            )

        seen.add(equipment_id)

        original = checklist_items[equipment_id]

        item = {
            **original,
            **data,
            "quantity": original["quantity"],
        }

        if item["damaged"]:
            checked_quantity = (
                item["checked_qty"]
                if item["checked_qty"] is not None
                else item["quantity"] if item["checked"] else 0
            )

            if (
                item["damaged_qty"] < 1
                or item["damaged_qty"] > checked_quantity
                or item["damaged_qty"] > item["quantity"]
            ):
                raise HTTPException(
                    400,
                    "Quantidade danificada inválida: deve ser maior que zero "
                    "e não ultrapassar a quantidade conferida"
                )

        item["missing_qty"] = calculate_missing_quantity(item)
        items.append(item)

    for equipment_id, original in checklist_items.items():
        if equipment_id not in seen:
            items.append(original)

    async def persistir(session):
        upd = {"items": items, "updated_at": now_iso()}
        if body.finalize:
            upd |= {"status": "done", "completed_at": now_iso(), "completed_by": user["id"], "completed_by_name": user["name"]}
        resultado = await db.checklists.update_one(
            {
                "id": cl["id"],
                "company_id": user["company_id"],
                "status": {"$ne": "done"},
            },
            {"$set": upd},
            session=session,
        )
        if resultado.matched_count == 0:
            raise HTTPException(
                409,
                "Checklist alterado ou finalizado por outra requisição",
            )
    
        if body.finalize:
            for i in items:
                if i["damaged"]:
                    maintenance_key = f"{cl['id']}:{i['equipment_id']}"
                    await db.maintenance.update_one(
                        {
                            "company_id": user["company_id"],
                            "checklist_maintenance_key": maintenance_key,
                        },
                        {
                            "$setOnInsert": {
                                "id": new_id(),
                                "company_id": user["company_id"],
                                "checklist_maintenance_key": maintenance_key,
                                "equipment_id": i["equipment_id"],
                                "event_id": evid,
                                "event_name": ev["name"],
                                "quantity": max(1, i["damaged_qty"]),
                                "note": i["note"],
                                "status": "open",
                                "reported_by": user["name"],
                                "source": "Saída" if ctype == "out" else "Retorno",
                                "created_at": now_iso(),
                            }
                        },
                        upsert=True,
                    session=session,
                    )

    if body.finalize:
        await execute_checklist_transaction(persistir)
    else:
        await persistir(None)
    return await get_or_create_checklist(ev, ctype)


async def execute_checklist_transaction(operations):
    async with await db.client.start_session() as session:
        async with session.start_transaction():
            return await operations(session)


# ---------------- Maintenance ----------------
class MaintenanceIn(BaseModel):
    equipment_id: str
    quantity: int = 1
    note: str = ""


class ResolveIn(BaseModel):
    resolution: str = ""


@api.get("/maintenance")
async def list_maintenance(status: str = "open", user=Depends(current_user)):
    docs = await db.maintenance.find({"company_id": user["company_id"], "status": status}, NOP).sort("created_at", -1).to_list(500)
    eq = {e["id"]: e async for e in db.equipment.find({"company_id": user["company_id"]}, NOP)}
    for d in docs:
        e = eq.get(d["equipment_id"], {})
        d["equipment_name"] = e.get("name", "(removido)")
        d["category"] = e.get("category", "other")
    return docs


@api.post("/maintenance")
async def add_maintenance(body: MaintenanceIn, user=Depends(current_user)):
    d = body.model_dump() | {"id": new_id(), "company_id": user["company_id"], "status": "open", "reported_by": user["name"], "source": "Manual", "created_at": now_iso()}
    await db.maintenance.insert_one(dict(d))
    return d


@api.put("/maintenance/{mid}/resolve")
async def resolve_maintenance(mid: str, body: ResolveIn, user=Depends(editor)):
    await db.maintenance.update_one({"id": mid, "company_id": user["company_id"]},
                                    {"$set": {"status": "done", "resolution": body.resolution, "resolved_at": now_iso(), "resolved_by": user["name"]}})
    return {"ok": True}


# ---------------- Chat ----------------
class MessageIn(BaseModel):
    text: str


@api.get("/chat")
async def get_chat(since: Optional[str] = None, user=Depends(current_user)):
    q = {"company_id": user["company_id"]}
    if since:
        q["created_at"] = {"$gt": since}
    docs = await db.messages.find(q, NOP).sort("created_at", -1).to_list(200)
    return list(reversed(docs))


@api.post("/chat")
async def post_chat(body: MessageIn, user=Depends(current_user)):
    if not body.text.strip():
        raise HTTPException(400, "Mensagem vazia")
    m = {"id": new_id(), "company_id": user["company_id"], "user_id": user["id"], "user_name": user["name"], "text": body.text.strip()[:2000], "created_at": now_iso()}
    await db.messages.insert_one(dict(m))
    return m


# ---------------- Dashboard ----------------
@api.get("/dashboard")
async def dashboard(user=Depends(current_user)):
    cid = user["company_id"]
    now = now_iso()
    upcoming = await db.events.find({"company_id": cid, "end": {"$gte": now}}, NOP).sort("start", 1).to_list(50)
    conf = await compute_conflicts(cid, upcoming)
    for e in upcoming:
        e["conflicts"] = conf.get(e["id"], [])
    mine = [e for e in upcoming if user["id"] in e.get("team", []) or e.get("load_responsible") == user["id"]]
    return {
        "upcoming": upcoming[:20],
        "mine": mine[:10],
        "conflict_events": sum(1 for e in upcoming if e["conflicts"]),
        "maintenance_open": await db.maintenance.count_documents({"company_id": cid, "status": "open"}),
        "equipment_count": await db.equipment.count_documents({"company_id": cid}),
        "members_count": await db.users.count_documents({"company_id": cid}),
    }


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.equipment.create_index([("company_id", 1)])
    await db.events.create_index([("company_id", 1), ("start", 1)])
    await db.messages.create_index([("company_id", 1), ("created_at", -1)])
    await db.maintenance.create_index(
        [("company_id", 1), ("checklist_maintenance_key", 1)],
        unique=True,
        partialFilterExpression={
            "checklist_maintenance_key": {"$type": "string"}
        },
        name="unique_checklist_maintenance",
    )
    try:
        init_storage()
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
