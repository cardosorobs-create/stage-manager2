import os
import sys
import asyncio
from pathlib import Path

import pytest
from mongomock_motor import AsyncMongoMockClient

os.environ["MONGO_URL"] = "mongodb://127.0.0.1:27099"
os.environ["DB_NAME"] = "stagemanager_teste"
os.environ["JWT_SECRET"] = "chave-ficticia-apenas-para-testes"
os.environ["APP_NAME"] = "StageManager Teste"

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


def test_case_nao_pode_ultrapassar_estoque(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR 5m",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        novo_case = server.EquipmentIn(
            name="Case B",
            is_case=True,
            case_items=[
                server.CaseItemIn(
                    equipment_id="cabo-xlr",
                    quantity=10,
                )
            ],
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.validate_case_items(
                novo_case, "empresa-teste"
            )

        assert erro.value.status_code == 400
        assert "Estoque insuficiente" in erro.value.detail

    asyncio.run(verificar())


def test_case_aceita_quantidade_disponivel(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR 5m",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        novo_case = server.EquipmentIn(
            name="Case B",
            is_case=True,
            case_items=[
                server.CaseItemIn(
                    equipment_id="cabo-xlr",
                    quantity=8,
                )
            ],
        )

        await server.validate_case_items(
            novo_case, "empresa-teste"
        )

    asyncio.run(verificar())


def test_case_nao_pode_conter_outro_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "case-a",
            "company_id": "empresa-teste",
            "name": "Case de Cabos A",
            "quantity": 1,
            "is_case": True,
            "case_items": [],
        })

        novo_case = server.EquipmentIn(
            name="Case de Cabos B",
            is_case=True,
            case_items=[
                server.CaseItemIn(
                    equipment_id="case-a",
                    quantity=1,
                )
            ],
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.validate_case_items(
                novo_case, "empresa-teste"
            )

        assert erro.value.status_code == 400
        assert "case dentro de outro" in erro.value.detail

    asyncio.run(verificar())


def test_case_nao_aceita_equipamento_duplicado(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)
        await banco.equipment.insert_one({
            "id": "cabo-xlr-5m",
            "company_id": "empresa-teste",
            "name": "Cabo XLR 5m",
            "quantity": 20,
            "is_case": False,
        })

        novo_case = server.EquipmentIn(
            name="Case de Cabos XLR",
            is_case=True,
            case_items=[
                server.CaseItemIn(
                    equipment_id="cabo-xlr-5m",
                    quantity=5,
                ),
                server.CaseItemIn(
                    equipment_id="cabo-xlr-5m",
                    quantity=3,
                ),
            ],
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.validate_case_items(
                novo_case, "empresa-teste"
            )

        assert erro.value.status_code == 400
        assert "duplicado" in erro.value.detail.lower()

    asyncio.run(verificar())


def test_nao_permite_reduzir_estoque_abaixo_dos_cases(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        alteracao = server.EquipmentIn(
            name="Cabo XLR",
            quantity=10,
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.update_equipment(
                "cabo-xlr",
                alteracao,
                user={"company_id": "empresa-teste"},
            )

        assert erro.value.status_code == 400
        assert "12 unidades" in erro.value.detail

    asyncio.run(verificar())


def test_edicao_preserva_itens_do_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        alteracao = server.EquipmentIn(
            name="Case A - Atualizado",
            quantity=1,
        )

        resultado = await server.update_equipment(
            "case-a",
            alteracao,
            user={"company_id": "empresa-teste"},
        )

        assert resultado["is_case"] is True
        assert resultado["case_items"] == [
            {"equipment_id": "cabo-xlr", "quantity": 12}
        ]
        assert resultado["name"] == "Case A - Atualizado"

    asyncio.run(verificar())


def test_nao_permite_excluir_equipamento_dentro_de_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        with pytest.raises(server.HTTPException) as erro:
            await server.delete_equipment(
                "cabo-xlr",
                user={"company_id": "empresa-teste"},
            )

        assert erro.value.status_code == 400
        assert "Case A" in erro.value.detail

        equipamento = await banco.equipment.find_one(
            {"id": "cabo-xlr"}
        )
        assert equipamento is not None

    asyncio.run(verificar())


def test_nao_permite_transformar_equipamento_vinculado_em_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "quantity": 20,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 12}
                ],
            },
        ])

        alteracao = server.EquipmentIn(
            name="Cabo XLR",
            quantity=20,
            is_case=True,
            case_items=[],
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.update_equipment(
                "cabo-xlr",
                alteracao,
                user={"company_id": "empresa-teste"},
            )

        assert erro.value.status_code == 400

        equipamento = await banco.equipment.find_one(
            {"id": "cabo-xlr"}
        )
        assert equipamento["is_case"] is False

    asyncio.run(verificar())


def test_multiplas_unidades_de_case_respeitam_estoque(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone-1",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "quantity": 10,
            "is_case": False,
            "case_items": [],
        })

        case = server.EquipmentIn(
            name="Case de Microfones",
            category="audio",
            quantity=3,
            is_case=True,
            case_items=[
                server.CaseItemIn(
                    equipment_id="microfone-1",
                    quantity=4,
                )
            ],
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.validate_case_items(
                case,
                "empresa-teste",
            )

        assert erro.value.status_code == 400

    asyncio.run(verificar())
