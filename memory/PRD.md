# StageManager — PRD

## Problema original
App (Android, iOS, web para PC/Mac) para locadora de som, luz e painel LED: estoque de equipamentos do galpão, eventos (data/hora/equipe/responsável pela carga), agenda com alerta de conflito, rider anexado, checklist de saída/retorno com avarias → manutenção, painel do galpão em tela grande, anotações, chat da empresa, login por e-mail com admin/gerente/colaborador.

## Escolhas do usuário
Login e-mail/senha (JWT) + Google (Emergent); rider por upload (Object Storage); ícones por categoria + foto opcional; chat geral da empresa; tema escuro estilo palco. Nome: StageManager, logo enviada.

## Arquitetura
- Backend FastAPI (/app/backend/server.py), MongoDB, multiempresa por company_id; JWT de 7 dias; Emergent Object Storage para rider/fotos.
- Frontend Expo Router: abas Painel/Agenda/Estoque/Chat (NativeTabs no iOS 26+), telas evento, formulários, checklist, manutenção, equipe, painel do galpão.

## Implementado (out/2026)
- Auth: nova empresa (admin), 1º acesso de convidado, Google login, funções admin/gerente/colaborador
- Estoque CRUD com categorias/ícones, foto, anotações, histórico de manutenção
- Eventos com equipe, responsável pela carga, itens, rider, notas; conflitos de quantidade em eventos sobrepostos
- Agenda mensal com pontos de evento/conflito
- Checklist saída/retorno, avarias criam manutenção; aba Manutenção com resolver
- Painel do Galpão (grade responsiva, atualização a cada 5s)
- Chat da empresa (atualização a cada 4s)
- Marca StageManager: nome, ícone, splash, logo no login
- Testes: backend 15/15 pytest, frontend 12/12 fluxos

## Backlog
- P1: notificação de escala por e-mail, exportar checklist em PDF, seletor de data nativo
- P2: QR code por equipamento para conferência, relatórios de uso, chat por evento
