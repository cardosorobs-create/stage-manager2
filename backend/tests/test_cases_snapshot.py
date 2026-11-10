import asyncio
from mongomock_motor import AsyncMongoMockClient

from test_cases_stock import server


def test_reserva_preserva_composicao_original_do_case(monkeypatch):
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

        reserva = server.EventIn(
            name="Evento A",
            start="2026-12-01T18:00:00+00:00",
            end="2026-12-01T23:00:00+00:00",
            items=[
                server.ItemIn(
                    equipment_id="case-a",
                    quantity=1,
                )
            ],
        )

        await server.create_event(
            reserva,
            user={"company_id": "empresa-teste"},
        )

        evento = await banco.events.find_one(
            {"name": "Evento A"}
        )

        assert evento is not None
        assert evento["case_snapshots"]["case-a"]["case_items"] == [
            {"equipment_id": "cabo-xlr", "quantity": 12}
        ]

        await banco.equipment.update_one(
            {"id": "case-a"},
            {"$set": {
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 8}
                ]
            }},
        )

        evento_atualizado = await banco.events.find_one(
            {"name": "Evento A"}
        )

        assert evento_atualizado["case_snapshots"]["case-a"]["case_items"] == [
            {"equipment_id": "cabo-xlr", "quantity": 12}
        ]

    asyncio.run(verificar())


def test_edicao_reserva_atualiza_snapshots_sem_perder_original(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 8}
                ],
            },
            {
                "id": "case-b",
                "company_id": "empresa-teste",
                "name": "Case B",
                "quantity": 1,
                "is_case": True,
                "case_items": [
                    {"equipment_id": "cabo-xlr", "quantity": 3}
                ],
            },
        ])

        await banco.events.insert_one({
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
            "start": "2026-12-01T18:00:00+00:00",
            "end": "2026-12-01T23:00:00+00:00",
            "items": [
                {"equipment_id": "case-a", "quantity": 1}
            ],
            "case_snapshots": {
                "case-a": {
                    "case_items": [
                        {"equipment_id": "cabo-xlr", "quantity": 12}
                    ]
                }
            },
        })

        body = server.EventIn(
            name="Evento Teste Editado",
            start="2026-12-01T18:00:00+00:00",
            end="2026-12-01T23:00:00+00:00",
            items=[
                server.ItemIn(equipment_id="case-a", quantity=1),
                server.ItemIn(equipment_id="case-b", quantity=1),
            ],
        )

        await server.update_event(
            "evento-teste",
            body,
            user={"company_id": "empresa-teste"},
        )

        evento = await banco.events.find_one({"id": "evento-teste"})

        assert evento["case_snapshots"]["case-a"]["case_items"] == [
            {"equipment_id": "cabo-xlr", "quantity": 12}
        ]
        assert evento["case_snapshots"]["case-b"]["case_items"] == [
            {"equipment_id": "cabo-xlr", "quantity": 3}
        ]

    asyncio.run(verificar())


def test_remocao_case_limpa_snapshot(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "quantity": 1,
                "is_case": True,
                "case_items": [],
            },
            {
                "id": "case-b",
                "company_id": "empresa-teste",
                "name": "Case B",
                "quantity": 1,
                "is_case": True,
                "case_items": [],
            },
        ])

        await banco.events.insert_one({
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
            "start": "2026-12-01T18:00:00+00:00",
            "end": "2026-12-01T23:00:00+00:00",
            "items": [
                {"equipment_id": "case-a", "quantity": 1},
                {"equipment_id": "case-b", "quantity": 1},
            ],
            "case_snapshots": {
                "case-a": {"case_items": []},
                "case-b": {"case_items": []},
            },
        })

        body = server.EventIn(
            name="Evento Teste",
            start="2026-12-01T18:00:00+00:00",
            end="2026-12-01T23:00:00+00:00",
            items=[
                server.ItemIn(equipment_id="case-b", quantity=1)
            ],
        )

        await server.update_event(
            "evento-teste",
            body,
            user={"company_id": "empresa-teste"},
        )

        evento = await banco.events.find_one({"id": "evento-teste"})

        assert "case-a" not in evento["case_snapshots"]
        assert "case-b" in evento["case_snapshots"]

    asyncio.run(verificar())
