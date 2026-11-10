import os
import sys
import asyncio
from pathlib import Path

from dotenv import dotenv_values

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

CONFIG = Path(__file__).parent / ".env.integration"
ENV = dotenv_values(CONFIG)

assert ENV["MONGO_URL"].startswith(
    "mongodb://127.0.0.1:27017/"
)

assert ENV["DB_NAME"] == "stagemanager_transacoes_teste"

os.environ.update({
    key: value
    for key, value in ENV.items()
    if value is not None
})

import server


def test_conexao_mongodb_local():
    async def verificar():
        resultado = await server.db.command("ping")
        assert resultado["ok"] == 1

    asyncio.run(verificar())

    assert server.db.name == "stagemanager_transacoes_teste"
    assert server.client.address == ("127.0.0.1", 27017)
