import os
import sys
import asyncio
from pathlib import Path
from unittest.mock import patch

import pytest
from dotenv import dotenv_values

@pytest.fixture(scope="module")
def integration_loop():
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    yield loop

    server.client.close()
    loop.run_until_complete(asyncio.sleep(0))
    loop.close()
    asyncio.set_event_loop(None)

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

ENV = dotenv_values(Path(__file__).parent / ".env.integration")

assert ENV["MONGO_URL"].startswith("mongodb://127.0.0.1:27017/")
assert ENV["DB_NAME"] == "stagemanager_transacoes_teste"

os.environ.update({
    key: value
    for key, value in ENV.items()
    if value is not None
})

import server


@pytest.fixture
def banco():
    return server.db


def test_falha_na_manutencao_reverte_finalizacao(banco, monkeypatch, integration_loop):
    async def verificar():
        await banco.checklists.delete_many({})
        await banco.maintenance.delete_many({})
        await banco.events.delete_many({})
        await banco.equipment.delete_many({})

        await banco.equipment.insert_one({
            "id": "microfone-integracao",
            "company_id": "empresa-integracao",
            "name": "Microfone",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-integracao",
            "company_id": "empresa-integracao",
            "name": "Evento Integração",
            "items": [{
                "equipment_id": "microfone-integracao",
                "quantity": 5,
            }],
        })

        usuario = {
            "id": "admin-integracao",
            "name": "Administrador Integração",
            "company_id": "empresa-integracao",
            "role": "admin",
        }

        body = server.ChecklistIn(
            items=[
                server.CheckItemIn(
                    equipment_id="microfone-integracao",
                    checked=True,
                    checked_qty=5,
                    damaged=True,
                    damaged_qty=2,
                )
            ],
            finalize=True,
        )

        evento = await banco.events.find_one({
            "id": "evento-integracao"
        })

        await server.get_or_create_checklist(evento, "out")

        classe_colecao = type(banco.maintenance)
        original_update = classe_colecao.update_one

        async def update_com_falha(self, *args, **kwargs):
            if self.name == "maintenance":
                raise RuntimeError(
                    "Falha simulada na manutenção"
                )

            return await original_update(
                self, *args, **kwargs
            )

        monkeypatch.setattr(
            classe_colecao,
            "update_one",
            update_com_falha,
        )

        with pytest.raises(RuntimeError):
            await server.save_checklist(
                "evento-integracao",
                "out",
                body,
                user=usuario,
            )

        checklist = await banco.checklists.find_one({
            "event_id": "evento-integracao",
            "type": "out",
        })

        assert checklist["status"] == "open"

        assert await banco.maintenance.count_documents({
            "event_id": "evento-integracao",
        }) == 0

    integration_loop.run_until_complete(verificar())


def test_finalizacoes_concorrentes_preservam_dados(banco, integration_loop):
    async def verificar():
        await banco.checklists.delete_many({})
        await banco.maintenance.delete_many({})
        await banco.events.delete_many({})
        await banco.equipment.delete_many({})

        await banco.equipment.insert_one({
            "id": "microfone-concorrencia",
            "company_id": "empresa-integracao",
            "name": "Microfone",
            "quantity": 5,
        })

        await banco.events.insert_one({
            "id": "evento-concorrencia",
            "company_id": "empresa-integracao",
            "name": "Evento Concorrência",
            "items": [{
                "equipment_id": "microfone-concorrencia",
                "quantity": 5,
            }],
        })

        usuario = {
            "id": "admin-concorrencia",
            "name": "Administrador",
            "company_id": "empresa-integracao",
            "role": "admin",
        }

        evento = await banco.events.find_one({
            "id": "evento-concorrencia"
        })

        await server.get_or_create_checklist(evento, "out")

        def criar_body(quantidade):
            return server.ChecklistIn(
                items=[
                    server.CheckItemIn(
                        equipment_id="microfone-concorrencia",
                        checked=True,
                        checked_qty=5,
                        damaged=True,
                        damaged_qty=quantidade,
                    )
                ],
                finalize=True,
            )

        resultados = await asyncio.gather(
            server.save_checklist(
                "evento-concorrencia",
                "out",
                criar_body(1),
                user=usuario,
            ),
            server.save_checklist(
                "evento-concorrencia",
                "out",
                criar_body(2),
                user=usuario,
            ),
            return_exceptions=True,
        )

        checklist = await banco.checklists.find_one({
            "event_id": "evento-concorrencia",
            "type": "out",
        })

        manutencoes = await banco.maintenance.find({
            "event_id": "evento-concorrencia",
            "equipment_id": "microfone-concorrencia",
        }).to_list(None)

        assert checklist["status"] == "done"

        assert sum(
            not isinstance(resultado, Exception)
            for resultado in resultados
        ) == 1, "Esperada exatamente uma finalização aceita"

        assert len(manutencoes) == 1, "Manutenção duplicada"

        assert manutencoes[0]["quantity"] == (
            checklist["items"][0]["damaged_qty"]
        ), "Quantidade da manutenção diferente do checklist finalizado"

    integration_loop.run_until_complete(verificar())
