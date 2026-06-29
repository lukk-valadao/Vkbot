# VKBot Current State

## Project

- Projeto: VKBot
- Repositório: `git@github.com:lukk-valadao/Vkbot.git`
- Branches oficiais:
  - `master`: desenvolvimento integrado
  - `production`: deploy via GitHub Actions
- Commit final conhecido: `a474df7`

## Public Endpoints

- Frontend: `http://204.216.140.213:8000/`
- API health: `http://204.216.140.213:8001/health`

## Docker Services

- `frontend`
- `api`
- `bot`
- `db`

## Git Snapshot

- Branch local atual no momento do registro: `production`
- `master`, `origin/master`, `production` e `origin/production` apontam para `a474df7`
- Working tree estava limpo no momento do registro
- Não havia alterações pendentes fora da documentação

## Operational Notes

- O bot WhatsApp nao deve ser reiniciado sem janela propria.
- Evitar `docker compose down`.
- Evitar deploy completo manual as cegas.
- Deploy manual seletivo deve preferir `api` ou `frontend` com `--no-deps` quando o diagnostico justificar.

## Public Verification Snapshot

- Frontend publico observado por HTTP: `200 OK`
- Bundle JS publico atual observado: `/assets/index-DVTmIp_G.js`
- `Cache-Control`: `no-store, no-cache, must-revalidate, proxy-revalidate`
- `ETag`: `"6a41d3d2-322"`
- `Last-Modified`: `Mon, 29 Jun 2026 02:09:22 GMT`
- API publica `/health`: `200 OK`

## Critical Observation

Durante o polling inicial apos o GitHub Actions, a URL publica ainda respondeu com bundle antigo (`/assets/index-DkK6Z2v-.js`) e `Last-Modified` de `Wed, 24 Jun 2026`. Em verificacao posterior, a mesma URL ja passou a servir bundle novo (`/assets/index-DVTmIp_G.js`), consistente com o teste visual do usuario.

## Hypothesis Classification

- `1. Cache do navegador do usuario`: Provavel.
- `2. Cache intermediario/proxy`: Precisa validacao.
- `3. Container frontend publico nao foi recriado apesar do Actions success`: Descartada com base no resultado visual final e na troca posterior de bundle/`Last-Modified`.
- `4. Workflow atualiza outra pasta/host`: Descartada para este ciclo, porque o frontend publico atual acabou refletindo a atualizacao esperada.
- `5. Workflow fez deploy mas preservou artefato antigo por cache Docker ou volume`: Precisa validacao.
- `6. Validacao por polling ocorreu antes do deploy terminar totalmente`: Provavel.
- `7. O bundle mudou depois e o teste visual do usuario confirmou sucesso`: Confirmada.

## Incident Summary

- GitHub Actions `Deploy VPS` com status `Success`: Confirmada.
- Usuario confirmou visualmente que o frontend publico ficou correto: Confirmada.
- A divergencia publica observada durante o polling inicial foi temporaria e nao permaneceu na verificacao posterior: Confirmada.
- Ainda vale manter uma verificacao tecnica final de bundle publico no pos-deploy para fechar o ciclo com menos ambiguidade: Confirmada como melhoria operacional.
