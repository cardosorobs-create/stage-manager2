import asyncio
import pytest
from mongomock_motor import AsyncMongoMockClient

from test_cases_stock import server


def test_conflito_entre_case_e_cabos_avulsos(monkeypatch):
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

        await banco.events.insert_many([
            {
                "id": "evento-a",
                "company_id": "empresa-teste",
                "name": "Evento A",
                "start": "2026-12-01T18:00:00+00:00",
                "end": "2026-12-01T23:00:00+00:00",
                "items": [
                    {"equipment_id": "case-a", "quantity": 1}
                ],
            },
            {
                "id": "evento-b",
                "company_id": "empresa-teste",
                "name": "Evento B",
                "start": "2026-12-01T19:00:00+00:00",
                "end": "2026-12-01T22:00:00+00:00",
                "items": [
                    {"equipment_id": "cabo-xlr", "quantity": 10}
                ],
            },
        ])

        conflitos = await server.compute_conflicts("empresa-teste")

        assert any(
            item["equipment_id"] == "cabo-xlr"
            and item["needed"] == 22
            and item["available"] == 20
            for item in conflitos["evento-a"]
        )

        assert any(
            item["equipment_id"] == "cabo-xlr"
            for item in conflitos["evento-b"]
        )

    asyncio.run(verificar())


def test_dois_cases_dentro_do_estoque_nao_geram_conflito(monkeypatch):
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
            {
                "id": "case-b",
                "company_id": "empresa-teste",
                "name": "Case B",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 8}
                ],
            },
        ])

        await banco.events.insert_many([
            {
                "id": "evento-a",
                "company_id": "empresa-teste",
                "name": "Evento A",
                "start": "2026-12-01T18:00:00+00:00",
                "end": "2026-12-01T23:00:00+00:00",
                "items": [
                    {"equipment_id": "case-a", "quantity": 1}
                ],
            },
            {
                "id": "evento-b",
                "company_id": "empresa-teste",
                "name": "Evento B",
                "start": "2026-12-01T19:00:00+00:00",
                "end": "2026-12-01T22:00:00+00:00",
                "items": [
                    {"equipment_id": "case-b", "quantity": 1}
                ],
            },
        ])

        conflitos = await server.compute_conflicts("empresa-teste")

        assert conflitos["evento-a"] == []
        assert conflitos["evento-b"] == []

    asyncio.run(verificar())


def test_reserva_multiplos_cases_multiplica_conteudo(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "quantity": 8,
                "is_case": False,
            },
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 2,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 5}
                ],
            },
        ])

        await banco.events.insert_one({
            "id": "evento-a",
            "company_id": "empresa-teste",
            "name": "Evento A",
            "start": "2026-12-01T18:00:00+00:00",
            "end": "2026-12-01T23:00:00+00:00",
            "items": [
                {"equipment_id": "case-a", "quantity": 2}
            ],
        })

        conflitos = await server.compute_conflicts("empresa-teste")

        assert any(
            item["equipment_id"] == "cabo-xlr"
            and item["needed"] == 10
            and item["available"] == 8
            for item in conflitos["evento-a"]
        )

    asyncio.run(verificar())


def test_conflitos_respeitam_snapshot_original_do_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "case-1",
                "company_id": "empresa-teste",
                "name": "Case de Microfones",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "microfone-1", "quantity": 6}
                ],
            },
            {
                "id": "microfone-1",
                "company_id": "empresa-teste",
                "name": "Microfone",
                "quantity": 5,
                "is_case": False,
                "case_items": [],
            },
        ])

        await banco.events.insert_many([
            {
                "id": "evento-1",
                "company_id": "empresa-teste",
                "name": "Evento com Case",
                "start": "2026-12-01T18:00:00",
                "end": "2026-12-01T23:00:00",
                "items": [
                    {"equipment_id": "case-1", "quantity": 1}
                ],
                "case_snapshots": {
                    "case-1": {
                        "case_items": [
                            {"equipment_id": "microfone-1", "quantity": 4}
                        ]
                    }
                },
            },
            {
                "id": "evento-2",
                "company_id": "empresa-teste",
                "name": "Evento com Microfone Avulso",
                "start": "2026-12-01T19:00:00",
                "end": "2026-12-01T22:00:00",
                "items": [
                    {"equipment_id": "microfone-1", "quantity": 1}
                ],
            },
        ])

        conflitos = await server.compute_conflicts("empresa-teste")

        assert conflitos["evento-1"] == []
        assert conflitos["evento-2"] == []

    asyncio.run(verificar())
