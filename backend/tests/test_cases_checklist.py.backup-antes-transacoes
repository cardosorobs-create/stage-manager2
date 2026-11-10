import asyncio
from mongomock_motor import AsyncMongoMockClient

from test_cases_stock import server


def test_checklist_inclui_equipamentos_internos_do_case(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "case-a",
                "company_id": "empresa-teste",
                "name": "Case A",
                "category": "cases",
                "quantity": 1,
                "is_case": True,
                "case_items": [],
            },
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "category": "cabos",
                "quantity": 20,
                "is_case": False,
            },
        ])

        evento = {
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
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
        }

        checklist = await server.get_or_create_checklist(
            evento, "out"
        )

        assert any(
            item["equipment_id"] == "case-a"
            for item in checklist["items"]
        )

        assert any(
            item["equipment_id"] == "cabo-xlr"
            and item["quantity"] == 12
            for item in checklist["items"]
        )

    asyncio.run(verificar())


def test_calculo_quantidade_faltante():
    item = {
        "equipment_id": "cabo-xlr",
        "quantity": 12,
        "checked_qty": 10,
    }

    faltantes = server.calculate_missing_quantity(item)

    assert faltantes == 2


def test_checklist_apresenta_quantidade_faltante(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "cabo-xlr",
            "company_id": "empresa-teste",
            "name": "Cabo XLR",
            "category": "cabos",
            "quantity": 20,
        })

        evento = {
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "items": [
                {"equipment_id": "cabo-xlr", "quantity": 12}
            ],
        }

        await banco.checklists.insert_one({
            "id": "checklist-teste",
            "event_id": "evento-teste",
            "company_id": "empresa-teste",
            "type": "out",
            "status": "open",
            "items": [{
                "equipment_id": "cabo-xlr",
                "checked": True,
                "checked_qty": 10,
                "note": "",
                "damaged": False,
                "damaged_qty": 1,
            }],
        })

        checklist = await server.get_or_create_checklist(
            evento, "out"
        )

        cabo = next(
            item for item in checklist["items"]
            if item["equipment_id"] == "cabo-xlr"
        )

        assert cabo["quantity"] == 12
        assert cabo["checked_qty"] == 10
        assert cabo["missing_qty"] == 2

    asyncio.run(verificar())


def test_checklist_finalizado_preserva_conferencia(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "cabo-xlr",
            "company_id": "empresa-teste",
            "name": "Cabo XLR",
            "category": "cabos",
            "quantity": 20,
        })

        evento = {
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "items": [
                {"equipment_id": "cabo-xlr", "quantity": 8}
            ],
        }

        await banco.checklists.insert_one({
            "id": "checklist-teste",
            "event_id": "evento-teste",
            "company_id": "empresa-teste",
            "type": "out",
            "status": "done",
            "items": [{
                "equipment_id": "cabo-xlr",
                "quantity": 12,
                "checked": True,
                "checked_qty": 10,
                "missing_qty": 2,
                "name": "Cabo XLR",
                "category": "cabos",
                "note": "",
                "damaged": False,
                "damaged_qty": 1,
            }],
        })

        checklist = await server.get_or_create_checklist(
            evento, "out"
        )

        cabo = checklist["items"][0]

        assert checklist["status"] == "done"
        assert cabo["quantity"] == 12
        assert cabo["checked_qty"] == 10
        assert cabo["missing_qty"] == 2

    asyncio.run(verificar())


def test_finalizacao_salva_quantidades_do_checklist(monkeypatch):
    async def verificar():
        client = AsyncMongoMockClient()
        banco = client["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "cabo-xlr",
            "company_id": "empresa-teste",
            "name": "Cabo XLR",
            "category": "cabos",
            "quantity": 20,
        })

        await banco.events.insert_one({
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
            "start": "2026-12-01T18:00:00+00:00",
            "end": "2026-12-01T23:00:00+00:00",
            "load_responsible": "usuario-teste",
            "items": [
                {"equipment_id": "cabo-xlr", "quantity": 12}
            ],
        })

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="cabo-xlr",
                    checked=True,
                    checked_qty=10,
                )
            ],
            finalize=True,
        )

        await server.save_checklist(
            "evento-teste",
            "out",
            body,
            user={
                "id": "usuario-teste",
                "name": "Usuário Teste",
                "role": "admin",
                "company_id": "empresa-teste",
            },
        )

        checklist = await banco.checklists.find_one({
            "event_id": "evento-teste",
            "type": "out",
        })

        assert checklist["status"] == "done"

        cabo = checklist["items"][0]

        assert cabo["quantity"] == 12
        assert cabo["checked_qty"] == 10
        assert cabo["missing_qty"] == 2

    asyncio.run(verificar())


def test_rota_get_checklist_recupera_dados_e_permissoes(monkeypatch):
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "cabo-xlr",
            "company_id": "empresa-teste",
            "name": "Cabo XLR",
            "category": "cabos",
            "quantity": 20,
        })

        await banco.events.insert_one({
            "id": "evento-teste",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
            "load_responsible": "usuario-responsavel",
            "items": [
                {"equipment_id": "cabo-xlr", "quantity": 12}
            ],
        })

        await banco.checklists.insert_one({
            "id": "checklist-teste",
            "event_id": "evento-teste",
            "company_id": "empresa-teste",
            "type": "out",
            "status": "open",
            "items": [{
                "equipment_id": "cabo-xlr",
                "checked": False,
                "checked_qty": 10,
                "note": "Conferidos dez cabos",
                "damaged": False,
                "damaged_qty": 0,
            }],
        })

        usuario = {
            "id": "usuario-responsavel",
            "company_id": "empresa-teste",
            "role": "collaborator",
        }

        resultado = await server.get_event_checklist(
            "evento-teste", "out", user=usuario
        )

        assert resultado["id"] == "checklist-teste"
        assert resultado["items"][0]["checked_qty"] == 10
        assert resultado["items"][0]["missing_qty"] == 2
        assert resultado["items"][0]["note"] == "Conferidos dez cabos"

        sem_permissao = {
            "id": "outro-usuario",
            "company_id": "empresa-teste",
            "role": "collaborator",
        }

        with pytest.raises(server.HTTPException) as erro:
            await server.get_event_checklist(
                "evento-teste", "out", user=sem_permissao
            )

        assert erro.value.status_code == 403

    asyncio.run(verificar())


def test_http_get_checklist_autenticacao_e_permissoes(monkeypatch):
    import httpx

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "cabo-xlr",
            "company_id": "empresa-teste",
            "name": "Cabo XLR",
            "category": "cabos",
            "quantity": 20,
        })

        await banco.events.insert_one({
            "id": "evento-http",
            "company_id": "empresa-teste",
            "name": "Evento HTTP",
            "load_responsible": "usuario-1",
            "items": [
                {"equipment_id": "cabo-xlr", "quantity": 12}
            ],
        })

        usuario = {
            "id": "usuario-1",
            "company_id": "empresa-teste",
            "role": "collaborator",
        }

        async def usuario_simulado():
            return usuario

        server.app.dependency_overrides[server.current_user] = usuario_simulado

        try:
            transport = httpx.ASGITransport(app=server.app)

            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as client:
                resposta = await client.get(
                    "/api/events/evento-http/checklist/out"
                )

                assert resposta.status_code == 200
                dados = resposta.json()
                assert dados["items"][0]["quantity"] == 12

                usuario["id"] = "outro-usuario"

                resposta = await client.get(
                    "/api/events/evento-http/checklist/out"
                )

                assert resposta.status_code == 403

        finally:
            server.app.dependency_overrides.clear()

    asyncio.run(verificar())


def test_http_get_checklist_rejeita_tipo_invalido(monkeypatch):
    import httpx

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.events.insert_one({
            "id": "evento-teste-tipo",
            "company_id": "empresa-teste",
            "name": "Evento Teste",
            "items": [],
        })

        async def usuario_simulado():
            return {
                "id": "admin-teste",
                "company_id": "empresa-teste",
                "role": "admin",
            }

        server.app.dependency_overrides[server.current_user] = usuario_simulado

        try:
            transport = httpx.ASGITransport(app=server.app)

            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as client:
                resposta = await client.get(
                    "/api/events/evento-teste-tipo/checklist/abc"
                )

                assert resposta.status_code == 400

            assert await banco.checklists.count_documents({}) == 0

        finally:
            server.app.dependency_overrides.clear()

    asyncio.run(verificar())


def test_http_put_checklist_rejeita_tipo_invalido(monkeypatch):
    import httpx

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        async def usuario_simulado():
            return {
                "id": "admin-teste",
                "company_id": "empresa-teste",
                "role": "admin",
            }

        server.app.dependency_overrides[server.current_user] = usuario_simulado

        try:
            transport = httpx.ASGITransport(app=server.app)

            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as client:
                resposta = await client.put(
                    "/api/events/evento-teste/checklist/abc",
                    json={"items": [], "finalize": False},
                )

                assert resposta.status_code == 400

            assert await banco.checklists.count_documents({}) == 0

        finally:
            server.app.dependency_overrides.clear()

    asyncio.run(verificar())


def test_checklist_rejeita_danificados_acima_dos_conferidos(monkeypatch):
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone-1",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 3,
        })

        await banco.events.insert_one({
            "id": "evento-danificados",
            "company_id": "empresa-teste",
            "name": "Evento Danificados",
            "items": [
                {"equipment_id": "microfone-1", "quantity": 3}
            ],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone-1",
                    checked_qty=2,
                    damaged=True,
                    damaged_qty=5,
                )
            ],
            finalize=True,
        )

        with pytest.raises(server.HTTPException) as erro:
            await server.save_checklist(
                "evento-danificados", "out", body, user=usuario
            )

        assert erro.value.status_code == 400
        assert await banco.maintenance.count_documents({}) == 0

    asyncio.run(verificar())


def test_salvamento_parcial_preserva_outros_equipamentos(monkeypatch):
    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "microfone",
                "company_id": "empresa-teste",
                "name": "Microfone",
                "category": "audio",
                "quantity": 3,
            },
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "category": "cabos",
                "quantity": 5,
            },
        ])

        await banco.events.insert_one({
            "id": "evento-parcial",
            "company_id": "empresa-teste",
            "name": "Evento Parcial",
            "items": [
                {"equipment_id": "microfone", "quantity": 3},
                {"equipment_id": "cabo-xlr", "quantity": 5},
            ],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        await server.get_or_create_checklist(
            await banco.events.find_one(
                {"id": "evento-parcial"}, {"_id": 0}
            ),
            "out",
        )

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone",
                    checked_qty=2,
                )
            ],
            finalize=False,
        )

        resultado = await server.save_checklist(
            "evento-parcial", "out", body, user=usuario
        )

        itens = {
            item["equipment_id"]: item
            for item in resultado["items"]
        }

        assert len(itens) == 2
        assert itens["microfone"]["checked_qty"] == 2
        assert itens["cabo-xlr"]["quantity"] == 5

        salvo = await banco.checklists.find_one(
            {"event_id": "evento-parcial", "type": "out"}
        )

        assert len(salvo["items"]) == 2

    asyncio.run(verificar())


def test_finalizacao_parcial_preserva_todos_equipamentos(monkeypatch):
    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_many([
            {
                "id": "microfone",
                "company_id": "empresa-teste",
                "name": "Microfone",
                "category": "audio",
                "quantity": 3,
            },
            {
                "id": "cabo-xlr",
                "company_id": "empresa-teste",
                "name": "Cabo XLR",
                "category": "cabos",
                "quantity": 5,
            },
        ])

        await banco.events.insert_one({
            "id": "evento-finalizacao-parcial",
            "company_id": "empresa-teste",
            "name": "Evento Finalização Parcial",
            "items": [
                {"equipment_id": "microfone", "quantity": 3},
                {"equipment_id": "cabo-xlr", "quantity": 5},
            ],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        await server.save_checklist(
            "evento-finalizacao-parcial",
            "out",
            server.ChecklistIn(
                items=[
                    server.CheckItemIn(
                        equipment_id="cabo-xlr",
                        checked_qty=4,
                    ),
                ],
                finalize=False,
            ),
            user=usuario,
        )

        resultado = await server.save_checklist(
            "evento-finalizacao-parcial",
            "out",
            server.ChecklistIn(
                items=[
                    server.CheckItemIn(
                        equipment_id="microfone",
                        checked_qty=3,
                    ),
                ],
                finalize=True,
            ),
            user=usuario,
        )

        itens = {
            item["equipment_id"]: item
            for item in resultado["items"]
        }

        assert resultado["status"] == "done"
        assert len(itens) == 2
        assert itens["microfone"]["checked_qty"] == 3
        assert itens["cabo-xlr"]["checked_qty"] == 4
        assert itens["cabo-xlr"]["missing_qty"] == 1

        salvo = await banco.checklists.find_one({
            "event_id": "evento-finalizacao-parcial",
            "type": "out",
        })

        assert salvo["status"] == "done"
        assert len(salvo["items"]) == 2

    asyncio.run(verificar())


def test_checklist_finalizado_bloqueia_alteracoes(monkeypatch):
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-bloqueado",
            "company_id": "empresa-teste",
            "name": "Evento Bloqueado",
            "items": [
                {"equipment_id": "microfone", "quantity": 5}
            ],
        })

        await banco.checklists.insert_one({
            "id": "checklist-bloqueado",
            "event_id": "evento-bloqueado",
            "company_id": "empresa-teste",
            "type": "out",
            "status": "done",
            "items": [{
                "equipment_id": "microfone",
                "quantity": 5,
                "checked_qty": 5,
                "missing_qty": 0,
                "damaged": False,
            }],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        with pytest.raises(server.HTTPException) as erro:
            await server.save_checklist(
                "evento-bloqueado",
                "out",
                server.ChecklistIn(
                    items=[
                        server.CheckItemIn(
                            equipment_id="microfone",
                            checked_qty=2,
                        )
                    ],
                    finalize=False,
                ),
                user=usuario,
            )

        assert erro.value.status_code == 400

        salvo = await banco.checklists.find_one({
            "id": "checklist-bloqueado"
        })

        assert salvo["status"] == "done"
        assert salvo["items"][0]["checked_qty"] == 5

    asyncio.run(verificar())


def test_falha_finalizacao_nao_duplica_manutencao(monkeypatch):
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["stagemanager_teste"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-falha",
            "company_id": "empresa-teste",
            "name": "Evento Falha",
            "items": [{"equipment_id": "microfone", "quantity": 5}],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone",
                    checked_qty=5,
                    damaged=True,
                    damaged_qty=2,
                )
            ],
            finalize=True,
        )

        classe_colecao = type(banco.checklists)
        original_update = classe_colecao.update_one
        falhar_uma_vez = True

        async def update_com_falha(self, *args, **kwargs):
            nonlocal falhar_uma_vez
            if self.name == "checklists" and falhar_uma_vez:
                falhar_uma_vez = False
                raise RuntimeError("Falha simulada na atualização")
            return await original_update(self, *args, **kwargs)

        monkeypatch.setattr(
            classe_colecao, "update_one", update_com_falha
        )

        with pytest.raises(RuntimeError):
            await server.save_checklist(
                "evento-falha", "out", body, user=usuario
            )

        await server.save_checklist(
            "evento-falha", "out", body, user=usuario
        )

        assert await banco.maintenance.count_documents({
            "event_id": "evento-falha",
            "equipment_id": "microfone",
        }) == 1

    asyncio.run(verificar())


def test_indice_unico_manutencao_checklist():
    from pymongo.errors import DuplicateKeyError
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["teste_indice_manutencao"]

        await banco.maintenance.create_index(
            [("company_id", 1), ("checklist_maintenance_key", 1)],
            unique=True,
            partialFilterExpression={
                "checklist_maintenance_key": {"$type": "string"}
            },
            name="unique_checklist_maintenance",
        )

        registro = {
            "company_id": "empresa-teste",
            "checklist_maintenance_key": "checklist-1:microfone",
        }

        await banco.maintenance.insert_one(dict(registro))

        with pytest.raises(DuplicateKeyError):
            await banco.maintenance.insert_one(dict(registro))

        for _ in range(2):
            await banco.maintenance.insert_one({
                "company_id": "empresa-teste",
                "source": "Manual",
            })

        assert await banco.maintenance.count_documents({
            "source": "Manual"
        }) == 2

    asyncio.run(verificar())


def test_finalizacoes_simultaneas_nao_duplicam_manutencao(monkeypatch):
    async def verificar():
        banco = AsyncMongoMockClient()["teste_concorrencia"]
        monkeypatch.setattr(server, "db", banco)

        await banco.maintenance.create_index(
            [("company_id", 1), ("checklist_maintenance_key", 1)],
            unique=True,
            partialFilterExpression={
                "checklist_maintenance_key": {"$type": "string"}
            },
        )

        await banco.equipment.insert_one({
            "id": "microfone",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-concorrente",
            "company_id": "empresa-teste",
            "name": "Evento Concorrente",
            "items": [{"equipment_id": "microfone", "quantity": 5}],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone",
                    checked_qty=5,
                    damaged=True,
                    damaged_qty=2,
                )
            ],
            finalize=True,
        )

        resultados = await asyncio.gather(
            server.save_checklist(
                "evento-concorrente", "out", body, user=usuario
            ),
            server.save_checklist(
                "evento-concorrente", "out", body, user=usuario
            ),
            return_exceptions=True,
        )

        assert await banco.maintenance.count_documents({
            "event_id": "evento-concorrente",
            "equipment_id": "microfone",
        }) == 1

        checklist = await banco.checklists.find_one({
            "event_id": "evento-concorrente",
            "type": "out",
        })

        assert checklist is not None
        assert checklist["status"] == "done"
        assert checklist["items"][0]["damaged_qty"] == 2

        erros = [
            resultado for resultado in resultados
            if isinstance(resultado, Exception)
        ]

        assert all(
            isinstance(erro, server.HTTPException)
            and erro.status_code in (400, 409)
            for erro in erros
        ), f"Erros inesperados: {erros}"

    asyncio.run(verificar())


def test_finalizacoes_concorrentes_nao_sobrescrevem_dados(monkeypatch):
    async def verificar():
        banco = AsyncMongoMockClient()["teste_disputa_finalizacao"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-disputa",
            "company_id": "empresa-teste",
            "name": "Evento Disputa",
            "items": [{"equipment_id": "microfone", "quantity": 5}],
        })

        evento = await banco.events.find_one({"id": "evento-disputa"})
        await server.get_or_create_checklist(evento, "out")

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        classe = type(banco.checklists)
        original_update = classe.update_one
        primeira_atualizacao = asyncio.Event()
        liberar_primeira = asyncio.Event()
        contador = 0

        async def update_controlado(self, filtro, atualizacao, *args, **kwargs):
            nonlocal contador

            if (
                self.name == "checklists"
                and "status" in atualizacao.get("$set", {})
                and atualizacao["$set"]["status"] == "done"
            ):
                contador += 1
                if contador == 1:
                    primeira_atualizacao.set()
                    await liberar_primeira.wait()

            return await original_update(
                self, filtro, atualizacao, *args, **kwargs
            )

        monkeypatch.setattr(classe, "update_one", update_controlado)

        def criar_body(quantidade):
            return server.ChecklistIn(
                items=[
                    server.CheckItemIn(
                        equipment_id="microfone",
                        checked_qty=5,
                        damaged=True,
                        damaged_qty=quantidade,
                    )
                ],
                finalize=True,
            )

        primeira = asyncio.create_task(
            server.save_checklist(
                "evento-disputa", "out", criar_body(1), user=usuario
            )
        )

        await asyncio.wait_for(primeira_atualizacao.wait(), timeout=3)

        segunda = asyncio.create_task(
            server.save_checklist(
                "evento-disputa", "out", criar_body(2), user=usuario
            )
        )

        try:
            resultado_segunda = await asyncio.wait_for(segunda, timeout=3)
        except Exception as erro:
            resultado_segunda = erro
        finally:
            liberar_primeira.set()

        try:
            resultado_primeira = await asyncio.wait_for(
                primeira, timeout=3
            )
        except server.HTTPException as erro:
            resultado_primeira = erro

        checklist = await banco.checklists.find_one({
            "event_id": "evento-disputa",
            "type": "out",
        })

        manutencoes = await banco.maintenance.find({
            "event_id": "evento-disputa",
            "equipment_id": "microfone",
        }).to_list(None)

        assert len(manutencoes) == 1
        assert manutencoes[0]["quantity"] == checklist["items"][0]["damaged_qty"], (
            "Quantidade da manutenção diferente do checklist finalizado"
        )

        assert checklist["status"] == "done"

        assert checklist["items"][0]["damaged_qty"] == 2, (
            "Uma finalização posterior sobrescreveu os dados "
            "da finalização já concluída"
        )

        assert isinstance(resultado_primeira, server.HTTPException) or (
            isinstance(resultado_segunda, server.HTTPException)
        ), "As duas finalizações foram aceitas"

    asyncio.run(verificar())


def test_falha_ao_criar_manutencao_nao_deixa_checklist_inconsistente(monkeypatch):
    import pytest

    async def verificar():
        banco = AsyncMongoMockClient()["teste_falha_manutencao"]
        monkeypatch.setattr(server, "db", banco)

        await banco.equipment.insert_one({
            "id": "microfone",
            "company_id": "empresa-teste",
            "name": "Microfone",
            "category": "audio",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-falha-manutencao",
            "company_id": "empresa-teste",
            "name": "Evento Falha Manutenção",
            "items": [{"equipment_id": "microfone", "quantity": 5}],
        })

        usuario = {
            "id": "admin-teste",
            "name": "Administrador",
            "company_id": "empresa-teste",
            "role": "admin",
        }

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone",
                    checked_qty=5,
                    damaged=True,
                    damaged_qty=2,
                )
            ],
            finalize=True,
        )

        classe = type(banco.maintenance)
        original_update = classe.update_one
        falhar_uma_vez = True

        async def update_com_falha(self, *args, **kwargs):
            nonlocal falhar_uma_vez
            if self.name == "maintenance" and falhar_uma_vez:
                falhar_uma_vez = False
                raise RuntimeError("Falha simulada na manutenção")
            return await original_update(self, *args, **kwargs)

        monkeypatch.setattr(classe, "update_one", update_com_falha)

        with pytest.raises(RuntimeError):
            await server.save_checklist(
                "evento-falha-manutencao", "out", body, user=usuario
            )

        checklist = await banco.checklists.find_one({
            "event_id": "evento-falha-manutencao",
            "type": "out",
        })

        manutencoes = await banco.maintenance.find({
            "event_id": "evento-falha-manutencao",
        }).to_list(None)

        assert checklist["status"] != "done" or len(manutencoes) == 1, (
            "Checklist finalizado sem a manutenção correspondente"
        )

    asyncio.run(verificar())
