# Restauração do Banco Real Oracle para AWS — VKBot — 2026-07-01

## Objetivo

Restaurar com segurança o banco PostgreSQL real do VKBot da VPS Oracle para a VPS AWS, preservando backup dos dois lados, sem expor secrets, sem alterar código e sem fazer deploy/push.

## Ambiente Oracle de origem

- Hostname: `bot`
- Diretório: `/home/ubuntu/Vkbot`
- Git: `HEAD (detached)` em `a474df7`
- Banco validado: `whatabotz_data`
- Usuário do banco validado: `whatabotz`
- Observação operacional: o serviço `bot` da Oracle foi parado antes da subida do `bot` na AWS para evitar uso simultâneo do mesmo WhatsApp.

## Ambiente AWS de destino

- IP público: `15.229.2.254`
- Hostname: `ip-172-31-39-133`
- Diretório: `/home/ubuntu/Vkbot`
- Branch: `production`
- Commit: `a474df7`
- Banco validado: `whatabotz_data`
- Usuário do banco validado: `whatabotz`

## Backup AWS criado antes da restauração

- Caminho: `/home/ubuntu/backups/vkbot/aws_before_oracle_db_restore_20260701041253.sql`
- Tamanho: `392K` (`400740` bytes)

## Dump Oracle criado

- Caminho: `/home/ubuntu/backups/vkbot/vkbot_oracle_real_db_20260701041326.sql`
- Tamanho: `1.9M` (`1978112` bytes)

## Dump copiado para AWS

- Caminho: `/home/ubuntu/Vkbot/migration-artifacts/vkbot_oracle_real_db_20260701041326.sql`
- Tamanho validado: `1.9M` (`1978112` bytes)

## Método de restauração usado

1. Parada controlada na AWS de `api`, `bot` e `frontend`, mantendo `db` ativo.
2. Reset do schema:
   - `DROP SCHEMA public CASCADE;`
   - `CREATE SCHEMA public;`
3. Restauração final bem-sucedida com:
   - `docker exec -i vkbot-db-1 psql -v ON_ERROR_STOP=1 -U whatabotz -d whatabotz_data < /home/ubuntu/Vkbot/migration-artifacts/vkbot_oracle_real_db_20260701041326.sql`

## Contagens pós-restauração

- Usuários: `4`
- Profissionais: `3`
- Serviços: `6`
- Agendamentos: `14`
- Usuários sem `password_hash`: `0`

As contagens na AWS foram comparadas com a Oracle e coincidiram exatamente.

## Usuários preservados/importados

- `Admin` — `admin@lukk.com` — `superadmin` — ativo
- `Davi` — `email@exemplo.com` — `professional` — ativo
- `Gerente` — sem e-mail — `manager` — ativo
- `Luciano` — `0nth3ro4d@gmail.com` — `professional` — ativo

## Profissionais/barbeiros importados

- `Davi` — `Barbeiro` — ativo — `is_barber=true`
- `Luciano` — `Barbeiro` — ativo — `is_barber=true`
- `Luciano` — `barbeiro` — inativo — `is_barber=true`

## Serviços importados

- `Barba` — `50.00` — ativo
- `Barboterapia` — `65.00` — ativo
- `Combo I (Corte + Barba)` — `85.00` — ativo
- `Combo II` — `90.00` — ativo
- `Corte` — `50.00` — ativo
- `Sobrancelha` — `15.00` — ativo

## Validação de aplicação

- API `http://127.0.0.1:8001/health`: `{"status":"OK","message":"API is running"}` na tentativa `1`
- Frontend `http://127.0.0.1:8000/`: HTTP `200` na tentativa `1`
- `docker compose ps` na AWS após restauração:
  - `api`: `Up`
  - `frontend`: `Up`
  - `bot`: `Up`
  - `db`: `Up (healthy)`

## Status do bot após restauração

- O `bot` da Oracle foi parado antes da subida do `bot` na AWS.
- O `bot` na AWS iniciou com sucesso.
- Evidências nos logs:
  - canal interno de notificações ativo na porta `3010`
  - configuração carregada do banco
  - serviço marcado como online
- Scan de logs curtos em `api`, `bot`, `frontend` e `db`: sem ocorrências críticas para `error`, `timeout`, `Runtime.callFunctionOn`, `canCheckStatusRankingPosterGating`, `disconnected`, `ECONNRESET`, `SIGKILL`, `SIGTERM`, `migration`, `relation does not exist` ou `password authentication failed`

## Uso de RAM/disco após restauração

- RAM:
  - total: `3.7Gi`
  - usada: `1.2Gi`
  - disponível: `2.5Gi`
- Disco `/`:
  - total: `38G`
  - usado: `7.2G`
  - disponível: `31G`
  - uso: `20%`
- `docker stats --no-stream`:
  - `vkbot-bot-1`: `486.6MiB`
  - `vkbot-api-1`: `31.5MiB`
  - `vkbot-frontend-1`: `4.723MiB`
  - `vkbot-db-1`: `35.07MiB`

## Erros encontrados

- A primeira tentativa de restauração usando `docker compose exec -T db psql < dump.sql` executou o reset do schema, mas não materializou as tabelas do app na AWS.
- O problema foi identificado imediatamente pela validação do schema vazio e corrigido com a restauração final via `docker exec -i vkbot-db-1 psql < dump.sql`.
- Avisos não bloqueantes do `docker compose` sobre `VITE_API_KEY` e `VITE_SHADOWSEC_ACCESS_PASSWORD` apareceram no stdout, mas não impediram backup, restore nem subida dos containers.

## Observação crítica

Oracle não deve rodar simultaneamente com AWS usando o mesmo WhatsApp. Para esta janela, o `bot` da Oracle foi parado antes da subida do `bot` na AWS.

## Próximos passos

- Validar login administrativo na AWS
- Validar equipe/profissionais no painel
- Validar serviços
- Validar fluxo de agendamento
- Validar bot no WhatsApp
- Criar workflow AWS manual depois
