# Barber Bot

Bot de atendimento para barbearias com automacao via WhatsApp, painel administrativo, API em Node.js e persistencia em PostgreSQL. O projeto foi organizado para manter o bot em producao estavel, com evolucoes incrementais de seguranca e uma base DevSecOps documentada em `.sec`.

Neste repositorio, **DevSecOps e pratica basica**, nao fase opcional de fechamento. Isso significa tratar deploy, secrets, rede, validacao, observabilidade e hardening como parte do fluxo normal de entrega.

## Visao Geral

O Barber Bot automatiza fluxos de atendimento, agendamento, galeria de cortes, notificacoes em tempo real e gestao administrativa. A arquitetura separa o atendimento conversacional (`bot`), a API administrativa (`api`), o dashboard (`frontend`) e a infraestrutura (`infra`).

## Stack

- Node.js e Express na API administrativa
- PostgreSQL com queries parametrizadas via `pg`
- WhatsApp Web JS no bot
- React/Vite no frontend
- Docker Compose para execucao integrada
- JWT, Zod, Helmet, CORS restritivo e rate limiting
- AES-256-GCM para protecao de contexto de sessao quando configurado

## Funcionalidades Principais

- Atendimento via WhatsApp com fluxos configuraveis
- Agendamento por servico, profissional, data e horario
- Painel administrativo para leads, agenda, galeria, usuarios e configuracoes
- Notificacoes de profissionais via WhatsApp com log de status e retry interno
- Atualizacao de agenda e reagendamento com fluxo de notificacao ao profissional
- Endpoint operacional de fila real: `GET /api/professionals/queue-status`
- Exportacao de leads em PDF/CSV/e-mail
- Explorador administrativo de banco com validacao de identificadores
- Camada basica de inteligencia para fallback e sugestoes

## Seguranca Implementada

- JWT Authentication: login administrativo com token de expiracao de 8 horas.
- Zod Validation: validacao de payloads sensiveis antes da logica principal.
- PromptGuard: deteccao de tentativas de prompt injection, extracao de prompt e override de ferramentas.
- AES-256 Session Encryption: criptografia de contexto de sessao do bot quando `SESSION_ENCRYPTION_KEY` esta definida.
- SQL Injection Mitigation: queries parametrizadas e validacao de identificadores dinamicos.
- DevSecOps baseline: documentacao, checklists e relatorios centralizados em `.sec`.

## Estrutura do Projeto

```text
.
├── api/                 # API administrativa Express
├── bot/                 # Bot WhatsApp e servicos de dominio
├── frontend/            # Dashboard React/Vite
├── infra/               # SQL/init e suporte de infraestrutura
├── keygen/              # Materiais de licenciamento/chaves
├── .sec/                # Documentacao DevSecOps e seguranca
├── .agent/              # Ferramentas auxiliares de auditoria
├── docker-compose.yml
├── util.sh
└── README.md
```

## Como Executar

### 1. Instalar dependencias

```bash
cd api && npm install
cd ../bot && npm install
cd ../frontend && npm install
```

### 2. Configurar ambiente

```bash
cp .env.example .env
```

Preencha os valores reais no `.env`. Nao commite `.env`. Variaveis importantes:

- `JWT_SECRET`
- `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_NAME`, `DB_PORT`
- `ADMIN_API_KEY`
- `BOT_INTERNAL_URL`
- `NOTIFICATION_PROVIDER` ou `PROFESSIONAL_NOTIFICATION_PROVIDER`
- `PROFESSIONAL_NOTIFICATIONS_ENABLED`
- `WHATSAPP_ALLOWED_TEST_NUMBER` ou `WHATSAPP_NOTIFICATION_ALLOWLIST`
- `SESSION_ENCRYPTION_KEY`
- `OPENROUTER_API_KEY`, se a IA estiver habilitada

### 3. Executar em Docker

```bash
docker compose up -d --build
```

### 4. Executar modulos em desenvolvimento

```bash
cd api && npm run dev
cd bot && node index.js
cd frontend && npm run dev
```

## Testes

```bash
cd api && npm test
cd ../bot && npm test
```

Os testes atuais cobrem validacao de entrada, middleware JWT e deteccao basica de prompt injection.

## Documentacao DevSecOps

Toda documentacao de seguranca, auditoria, hardening e implementacao DevSecOps esta centralizada em [.sec/README.md](.sec/README.md).

O relato completo do deploy em Oracle Cloud, com desafios e solucoes aplicadas, esta em [.sec/reports/oracle-vps-deploy-report.md](.sec/reports/oracle-vps-deploy-report.md).

Este projeto tambem e o piloto do [ShadowSec](packages/shadowsec/README.md), uma camada reutilizavel de Security Orchestration e DevSecOps criada a partir das implementacoes de seguranca deste bot.

Leitura recomendada:

1. [.sec/README.md](.sec/README.md)
2. [.sec/implementation/start-here.md](.sec/implementation/start-here.md)
3. [.sec/guides/quick-start.md](.sec/guides/quick-start.md)
4. [.sec/guides/ci-cd-standard.md](.sec/guides/ci-cd-standard.md)
5. [.sec/guides/deploy-handover-checklist.md](.sec/guides/deploy-handover-checklist.md)
6. [.sec/reports/security-audit-report.md](.sec/reports/security-audit-report.md)
7. [.sec/architecture/file-structure.md](.sec/architecture/file-structure.md)

## Roadmap Futuro

- CI/CD com testes e gates de seguranca
- Security pipeline com `npm audit`, SAST e secret scanning
- Observabilidade para API, bot e eventos do WhatsApp
- Hardening de Docker, volumes e permissoes
- Politicas de rotacao de secrets e deploy keys
- Cobertura adicional de testes para rotas protegidas e fluxos criticos
- Threat modeling recorrente por release

## Estado Atual

O projeto possui uma base funcional de seguranca aplicada de forma incremental. Riscos residuais e proximos passos estao documentados em `.sec`, mantendo rastreabilidade para evolucao futura.
