# VKBot

Sistema completo de gestão e atendimento para barbearias, combinando automação via WhatsApp, gestão operacional, controle financeiro, notificações em tempo real e painel administrativo.

O VKBot foi desenvolvido para centralizar o fluxo de atendimento da barbearia em uma única plataforma, permitindo que clientes agendem horários pelo WhatsApp enquanto a equipe acompanha agenda, faturamento, profissionais e indicadores operacionais em tempo real.

---

# Principais Recursos

## Atendimento via WhatsApp

* Cadastro automático de clientes
* Agendamento guiado por conversa
* Reagendamento de horários
* Cancelamento de atendimentos
* Respostas inteligentes para dúvidas frequentes
* Fluxo conversacional baseado em estados

## Gestão de Agenda

* Agenda diária
* Agenda semanal
* Controle de status dos atendimentos
* Confirmação de agendamentos
* Fila operacional em tempo real
* Distribuição automática de clientes entre profissionais

## Área do Profissional

Acesso exclusivo via WhatsApp.

Funcionalidades:

* Agenda do dia
* Agenda da semana
* Próximos atendimentos
* Faturamento diário
* Faturamento semanal
* Notificações automáticas de novos agendamentos

## Financeiro

* Faturamento bruto
* Faturamento líquido
* Controle de comissões
* Ticket médio
* Resumo por profissional
* Controle de produtos e serviços

## Relatórios

* Relatório diário operacional
* Exportação em PDF
* Envio por e-mail
* Resumo financeiro consolidado

## Administração

* Gestão de clientes
* Gestão de profissionais
* Gestão de serviços
* Gestão de produtos
* Configurações da empresa
* Controle de usuários administrativos

---

# Arquitetura

```text
Cliente WhatsApp
        │
        ▼
   WhatsApp Bot
        │
        ▼
       API
        │
 ┌──────┼──────┐
 ▼      ▼      ▼
Agenda Financeiro Clientes
        │
        ▼
   PostgreSQL
        │
        ▼
 Dashboard React
```

---

# Stack Tecnológica

## Backend

* Node.js
* Express
* PostgreSQL
* pg

## Frontend

* React
* Vite

## Bot

* WhatsApp Web JS

## Infraestrutura

* Docker
* Docker Compose
* GitHub Actions
* Oracle Cloud VPS

## Segurança

* JWT Authentication
* Zod Validation
* Helmet
* Rate Limiting
* CORS Restritivo
* AES-256-GCM para sessões
* PromptGuard para proteção de IA

---

# Destaques Técnicos

## Fluxo Conversacional

O atendimento é baseado em estados conversacionais que permitem:

* Cadastro de clientes
* Agendamento passo a passo
* Recuperação de contexto
* Continuidade de atendimento

## Distribuição Inteligente

O sistema possui uma lógica de distribuição de clientes entre profissionais através do modo "Tanto Faz", equilibrando a carga de trabalho da equipe.

## Notificações em Tempo Real

Quando um atendimento é criado ou reagendado:

```text
Agendamento
      │
      ▼
API
      │
      ▼
Notification Service
      │
      ▼
WhatsApp do Profissional
```

## Relatórios Operacionais

O sistema gera relatórios consolidados contendo:

* Atendimentos concluídos
* Cancelamentos
* No-show
* Faturamento
* Comissões
* Desempenho da equipe

---

# Estrutura do Projeto

```text
.
├── api/                 # API administrativa
├── bot/                 # Bot WhatsApp
├── frontend/            # Dashboard React
├── infra/               # Infraestrutura e banco
├── keygen/              # Materiais de licenciamento
├── .sec/                # Documentação DevSecOps
├── docker-compose.yml
├── README.md
└── docs/
```

---

# Executando o Projeto

## Instalação

```bash
cd api && npm install
cd ../bot && npm install
cd ../frontend && npm install
```

## Configuração

```bash
cp .env.example .env
```

Configure as variáveis necessárias:

* JWT_SECRET
* DB_USER
* DB_PASSWORD
* DB_HOST
* DB_NAME
* DB_PORT
* ADMIN_API_KEY
* SESSION_ENCRYPTION_KEY
* OPENROUTER_API_KEY

---

## Docker

```bash
docker compose up -d --build
```

---

## Desenvolvimento

API:

```bash
cd api && npm run dev
```

Bot:

```bash
cd bot && node index.js
```

Frontend:

```bash
cd frontend && npm run dev
```

---

# Testes

API:

```bash
cd api && npm test
```

Bot:

```bash
cd bot && npm test
```

---

# Deploy

O deploy é automatizado via GitHub Actions.

Fluxo atual:

```text
git push origin master
        │
        ▼
GitHub Actions
        │
        ▼
SSH na VPS
        │
        ▼
Atualização do código
        │
        ▼
Build do Frontend
        │
        ▼
Validação HTTP
```

---

# Documentação

A documentação principal do projeto está em:

```text
docs/
├── README.md
├── CASE_STUDY_VKBOT.md
├── OPERACAO_E_DESENVOLVIMENTO.md
└── ARQUITETURA_DO_ATENDIMENTO.md
```

Consulte [docs/README.md](docs/README.md) para uma visão geral da documentação disponível.

Documentos adicionais de segurança:
* [.sec/README.md](.sec/README.md)
* [.sec/guides/quick-start.md](.sec/guides/quick-start.md)
* [.sec/guides/ci-cd-standard.md](.sec/guides/ci-cd-standard.md)

---

# Roadmap

## Em evolução

* Nexus (nova arquitetura conversacional)
* Inteligência de negócio
* Dashboards analíticos
* Automações avançadas
* Relatórios gerenciais
* Melhorias de observabilidade

---

# Status do Projeto

Status: Em produção e em desenvolvimento ativo.

Recursos já implementados:

* Atendimento WhatsApp
* Agendamentos
* Gestão de profissionais
* Financeiro
* Relatórios PDF
* Notificações automáticas
* Área do profissional
* Dockerização completa
* Deploy automatizado

O VKBot é utilizado como plataforma operacional para gestão de barbearias e continua evoluindo com foco em automação, experiência do cliente e inteligência operacional.
