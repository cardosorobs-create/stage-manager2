#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "=========================================="
echo " STAGEMANAGER - SUITE COMPLETA DE TESTES"
echo "=========================================="

echo ""
echo "[1/3] TESTES UNITARIOS E SIMULADOS"
echo "------------------------------------------"

unset STAGEMANAGER_REAL_MONGO_TESTS

python -m pytest tests -v -n 0 \
  --ignore=tests/test_checklist_mongo_integration.py \
  --ignore=tests/test_mongo_connection.py

echo ""
echo "[2/3] CONEXAO COM MONGODB REAL"
echo "------------------------------------------"

STAGEMANAGER_REAL_MONGO_TESTS=1 \
python -m pytest tests/test_mongo_connection.py -v -n 0

echo ""
echo "[3/3] TESTES DE INTEGRACAO REAL"
echo "------------------------------------------"

STAGEMANAGER_REAL_MONGO_TESTS=1 \
python -m pytest tests/test_checklist_mongo_integration.py -v -n 0

echo ""
echo "=========================================="
echo " TODOS OS TESTES FORAM APROVADOS!"
echo " STAGEMANAGER - VALIDACAO CONCLUIDA"
echo "=========================================="
