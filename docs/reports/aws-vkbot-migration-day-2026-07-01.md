# Migração AWS VKBot — Registro do Dia — 2026-07-01

## Resumo

Mudança de decisão executada com segurança: em vez de limpar e recriar dados manualmente na AWS, foi restaurado o banco real da Oracle na AWS.

## Decisão adotada

- Estratégia anterior descartada: limpeza/recriação manual de usuários, barbeiros, serviços e configurações.
- Estratégia executada: backup completo da AWS, dump do banco real Oracle, cópia do dump para a AWS e restauração controlada do schema `public`.

## Backups e artefatos

- Backup AWS antes da restauração:
  - `/home/ubuntu/backups/vkbot/aws_before_oracle_db_restore_20260701041253.sql`
  - `392K` (`400740` bytes)
- Dump Oracle real:
  - `/home/ubuntu/backups/vkbot/vkbot_oracle_real_db_20260701041326.sql`
  - `1.9M` (`1978112` bytes)
- Dump restaurado na AWS:
  - `/home/ubuntu/Vkbot/migration-artifacts/vkbot_oracle_real_db_20260701041326.sql`

## Execução na AWS

- `api`, `bot` e `frontend` foram parados antes da restauração.
- O schema `public` foi recriado.
- A restauração válida foi concluída com `docker exec -i vkbot-db-1 psql ... < dump.sql`.
- Depois da restauração, `api`, `frontend` e `bot` foram iniciados novamente.

## Validações finais

- Contagens restauradas e conferidas contra a Oracle:
  - usuários: `4`
  - profissionais: `3`
  - serviços: `6`
  - agendamentos: `14`
- Usuários sem `password_hash`: `0`
- API `/health`: `OK` na tentativa `1`
- Frontend local HTTP: `200` na tentativa `1`
- Logs curtos sem erros críticos
- `bot` Oracle parado antes da subida do `bot` AWS para evitar conflito de WhatsApp
- Recursos AWS após restauração:
  - RAM usada: `1.2Gi`
  - Disco `/`: `20%`

## Observações

- Não houve alteração de código.
- Não houve deploy.
- Não houve push.
- Não houve uso de GitHub Actions.
- Nenhum secret, `.env`, `password_hash` ou dump SQL foi adicionado ao Git.
