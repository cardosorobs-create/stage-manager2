"""Backend regression tests for Palco Logística."""
import os, uuid, pytest, requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://palco-logistica.preview.emergentagent.com").rstrip("/") + "/api"

ADMIN = {"email": "admin@palco.com", "password": "admin123"}
COLAB = {"email": "colab@palco.com", "password": "colab123"}


def _tok(creds):
    r = requests.post(f"{BASE}/auth/login", json=creds, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"], r.json()["user"]


@pytest.fixture(scope="module")
def admin():
    tok, user = _tok(ADMIN)
    return {"h": {"Authorization": f"Bearer {tok}"}, "user": user}


@pytest.fixture(scope="module")
def colab():
    tok, user = _tok(COLAB)
    return {"h": {"Authorization": f"Bearer {tok}"}, "user": user}


# ---------------- Auth ----------------
class TestAuth:
    def test_login_admin(self):
        r = requests.post(f"{BASE}/auth/login", json=ADMIN)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "admin"

    def test_login_wrong_password(self):
        r = requests.post(f"{BASE}/auth/login", json={"email": ADMIN["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_register_no_company_name_fails(self):
        email = f"TEST_new_{uuid.uuid4().hex[:6]}@x.com"
        r = requests.post(f"{BASE}/auth/register", json={"email": email, "password": "secret1", "name": "T"})
        assert r.status_code == 400

    def test_register_new_company(self):
        email = f"TEST_co_{uuid.uuid4().hex[:6]}@x.com"
        r = requests.post(f"{BASE}/auth/register",
                          json={"email": email, "password": "secret1", "name": "T", "company_name": "TEST_Co"})
        assert r.status_code == 200
        d = r.json()
        assert d["user"]["role"] == "admin" and d["company"]["name"] == "TEST_Co"

    def test_me(self, admin):
        r = requests.get(f"{BASE}/auth/me", headers=admin["h"])
        assert r.status_code == 200 and r.json()["user"]["email"] == ADMIN["email"]

    def test_me_no_token(self):
        assert requests.get(f"{BASE}/auth/me").status_code == 401


# ---------------- Members ----------------
class TestMembers:
    def test_list(self, admin):
        r = requests.get(f"{BASE}/members", headers=admin["h"])
        assert r.status_code == 200 and isinstance(r.json(), list)

    def test_collab_cannot_add(self, colab):
        r = requests.post(f"{BASE}/members", headers=colab["h"],
                          json={"email": "x@x.com", "name": "x", "role": "collaborator"})
        assert r.status_code == 403

    def test_admin_can_invite_and_change_role(self, admin):
        email = f"TEST_inv_{uuid.uuid4().hex[:6]}@x.com"
        r = requests.post(f"{BASE}/members", headers=admin["h"],
                          json={"email": email, "name": "Inv", "role": "collaborator"})
        assert r.status_code == 200
        mid = r.json()["id"]
        # Pending (not activated) users should be flagged
        assert r.json().get("pending") is True
        r2 = requests.put(f"{BASE}/members/{mid}", headers=admin["h"], json={"role": "manager"})
        assert r2.status_code == 200
        requests.delete(f"{BASE}/members/{mid}", headers=admin["h"])


# ---------------- Equipment ----------------
class TestEquipment:
    def test_collab_forbidden_post(self, colab):
        r = requests.post(f"{BASE}/equipment", headers=colab["h"],
                          json={"name": "x", "category": "audio", "quantity": 1})
        assert r.status_code == 403

    def test_crud(self, admin):
        payload = {"name": f"TEST_Caixa_{uuid.uuid4().hex[:6]}", "category": "audio", "quantity": 4}
        r = requests.post(f"{BASE}/equipment", headers=admin["h"], json=payload)
        assert r.status_code == 200
        eid = r.json()["id"]
        g = requests.get(f"{BASE}/equipment/{eid}", headers=admin["h"]).json()
        assert g["quantity"] == 4
        requests.put(f"{BASE}/equipment/{eid}", headers=admin["h"], json={**payload, "quantity": 6})
        assert requests.get(f"{BASE}/equipment/{eid}", headers=admin["h"]).json()["quantity"] == 6
        requests.delete(f"{BASE}/equipment/{eid}", headers=admin["h"])
        assert requests.get(f"{BASE}/equipment/{eid}", headers=admin["h"]).status_code == 404


# ---------------- Events + conflicts + checklist + maintenance ----------------
class TestEventsFlow:
    def test_full_flow(self, admin):
        # equipment stock=2
        eq = requests.post(f"{BASE}/equipment", headers=admin["h"],
                           json={"name": f"TEST_Mesa_{uuid.uuid4().hex[:6]}", "category": "audio", "quantity": 2}).json()
        eid = eq["id"]
        ev_payload = lambda name, s, e: {"name": name, "start": s, "end": e,
                                         "items": [{"equipment_id": eid, "quantity": 2}],
                                         "team": [], "load_responsible": admin["user"]["id"]}
        # bad time
        bad = requests.post(f"{BASE}/events", headers=admin["h"],
                            json=ev_payload("TEST_bad", "2026-11-10T10:00", "2026-11-10T09:00"))
        assert bad.status_code == 400
        e1 = requests.post(f"{BASE}/events", headers=admin["h"],
                           json=ev_payload("TEST_E1", "2026-11-15T10:00", "2026-11-15T18:00")).json()
        e2 = requests.post(f"{BASE}/events", headers=admin["h"],
                           json=ev_payload("TEST_E2", "2026-11-15T12:00", "2026-11-15T20:00")).json()
        # conflict (2+2 > 2)
        ev2 = requests.get(f"{BASE}/events/{e2['id']}", headers=admin["h"]).json()
        assert len(ev2["conflicts"]) >= 1
        assert ev2["conflicts"][0]["needed"] == 4
        # notes
        assert requests.put(f"{BASE}/events/{e1['id']}/notes", headers=admin["h"],
                            json={"notes": "hello"}).status_code == 200

        # checklist out, finalize with damage
        cl = requests.get(f"{BASE}/events/{e1['id']}/checklist/out", headers=admin["h"]).json()
        assert cl["can_edit"] is True and len(cl["items"]) == 1
        items = [{"equipment_id": eid, "checked": True, "note": "arranhado", "damaged": True, "damaged_qty": 1}]
        r = requests.put(f"{BASE}/events/{e1['id']}/checklist/out", headers=admin["h"],
                         json={"items": items, "finalize": True})
        assert r.status_code == 200 and r.json()["status"] == "done"

        # maintenance entry created
        m = requests.get(f"{BASE}/maintenance", headers=admin["h"]).json()
        mine = [x for x in m if x["equipment_id"] == eid]
        assert len(mine) >= 1
        mid = mine[0]["id"]
        # resolve
        assert requests.put(f"{BASE}/maintenance/{mid}/resolve", headers=admin["h"],
                            json={"resolution": "ok"}).status_code == 200

        # cleanup
        requests.delete(f"{BASE}/events/{e1['id']}", headers=admin["h"])
        requests.delete(f"{BASE}/events/{e2['id']}", headers=admin["h"])
        requests.delete(f"{BASE}/equipment/{eid}", headers=admin["h"])


# ---------------- Chat + dashboard ----------------
class TestChatDashboard:
    def test_chat_post_and_get(self, admin):
        txt = f"TEST_msg_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{BASE}/chat", headers=admin["h"], json={"text": txt})
        assert r.status_code == 200 and r.json()["text"] == txt
        got = requests.get(f"{BASE}/chat", headers=admin["h"]).json()
        assert any(m["text"] == txt for m in got)

    def test_chat_empty_rejected(self, admin):
        assert requests.post(f"{BASE}/chat", headers=admin["h"], json={"text": "  "}).status_code == 400

    def test_dashboard(self, admin):
        r = requests.get(f"{BASE}/dashboard", headers=admin["h"])
        assert r.status_code == 200
        d = r.json()
        for k in ("upcoming", "mine", "conflict_events", "maintenance_open", "equipment_count", "members_count"):
            assert k in d
