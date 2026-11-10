collect_ignore = ["backend_test.py"]


# Simulação de transações para testes com mongomock_motor
import copy
import pytest


@pytest.fixture(autouse=True)
def simular_transacoes_checklist(monkeypatch):
    import os
    if os.getenv('STAGEMANAGER_REAL_MONGO_TESTS') == '1':
        return

    import test_cases_stock

    server = test_cases_stock.server

    async def executar_simulado(operations):
        banco = server.db

        checklist_antes = await banco.checklists.find({}).to_list(None)
        manutencoes_antes = await banco.maintenance.find({}).to_list(None)

        try:
            return await operations(None)
        except Exception as erro:
            # A disputa de concorrência não deve desfazer uma gravação
            # realizada com sucesso por outra requisição.
            if isinstance(erro, server.HTTPException) and erro.status_code == 409:
                raise

            await banco.checklists.delete_many({})
            await banco.maintenance.delete_many({})

            if checklist_antes:
                await banco.checklists.insert_many(copy.deepcopy(checklist_antes))
            if manutencoes_antes:
                await banco.maintenance.insert_many(copy.deepcopy(manutencoes_antes))

            raise

    monkeypatch.setattr(
        server,
        "execute_checklist_transaction",
        executar_simulado,
    )
