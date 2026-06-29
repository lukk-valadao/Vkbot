# VKBot Deploy Runbook

## Official Deploy via `production`

Promocao oficial de `master` para `production`:

```bash
git fetch origin
git checkout production
git pull --ff-only origin production
git merge --ff-only origin/master
git push origin production
```

## Post-Actions Validation

Validacoes minimas na URL publica:

```bash
curl -I http://204.216.140.213:8000/
curl -s http://204.216.140.213:8000/ | grep -oE 'assets/[^"]+\.js|/assets/[^"]+\.js' | head
curl -I http://204.216.140.213:8001/health
```

## Surgical API Deploy on the Correct VPS

Usar apenas quando o diagnostico confirmar que a mudanca e exclusiva da API:

```bash
docker compose build api
docker compose up -d --no-deps api
```

## Surgical Frontend Deploy on the Correct VPS

Usar apenas quando o diagnostico confirmar que a mudanca e exclusiva do frontend:

```bash
docker compose build --no-cache frontend
docker compose up -d --no-deps frontend
```

## Official Workflow Summary

- Workflow: `.github/workflows/deploy-vps.yml`
- Gatilho: push na branch `production`
- Alvo configurado: VPS definida por `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` e `VPS_PORT`
- Diretorio remoto: `/home/ubuntu/Vkbot`
- Sync remoto: `git fetch origin production` seguido de `git reset --hard origin/production`
- Limpeza remota: `git clean -fd` preservando `.env`, `uploads/`, `bot/.wwebjs_auth/`, `bot/.wwebjs_cache/`, `bot/assets/`, `bot/config/` e `bot/license.jwt`
- Build remoto: `docker compose build --pull frontend api bot`
- Subida remota: `docker compose up -d --remove-orphans`

## Operational Risk

- O workflow oficial e um deploy completo, nao seletivo.
- Ele reconstrui `frontend`, `api` e `bot`.
- O `db` nao entra em `APP_SERVICES`, mas `docker compose up -d --remove-orphans` pode tocar a stack completa conforme o estado do Compose.
- O uso de `git reset --hard` no host remoto e aceitavel apenas porque o workflow trata a VPS como ambiente descartavel de deploy e preserva arquivos sensiveis explicitamente.
- Como o bot participa do build/subida oficial, existe risco operacional para a sessao WhatsApp e para QR novo, mesmo quando o workflow termina com sucesso.

## Alert

Se `localhost:8000` e `204.216.140.213:8000` servirem bundles diferentes, o deploy foi feito no host errado, ha proxy/NAT divergente, existe cache intermediario, ou a verificacao publica ocorreu antes da atualizacao final ficar visivel.
