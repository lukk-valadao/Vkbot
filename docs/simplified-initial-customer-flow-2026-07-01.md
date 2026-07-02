# Fase 1 - Simplified Initial Customer Flow

Data: 2026-07-01

## Problema

O fluxo atual do VKBot gerava fricção logo no começo da conversa:

- cliente novo era levado direto para coleta de nome
- o menu ficava bloqueado até o nome ser informado
- no primeiro agendamento, após confirmar data e horário, o bot iniciava um cadastro tardio com criação de PIN/senha

Isso aumentava a chance de truncar o atendimento antes do cliente chegar ao objetivo principal, que é agendar.

## Decisão de produto

Implementar apenas a Fase 1 agora:

- saudação inicial simples com:
  - `1️⃣ Agendamento`
  - `2️⃣ Menu`
- não pedir nome no início
- não criar PIN/senha no primeiro agendamento
- manter apenas customer mínimo por WhatsApp/`phone_id`

## Escopo da Fase 1

Incluído:

- `bot/src/handlers/messageHandler.js`
- testes do bot relacionados ao fluxo inicial e ao primeiro agendamento
- este relatório local em `docs/`

Excluído:

- liberação da opção `7` sem senha
- autenticação da Área do Cliente
- login de admin/gerente/profissional
- API de autenticação
- schema/migrations/banco
- Oracle
- VPS/AWS/produção
- GitHub Actions

## O que foi alterado

### 1. Entrada inicial simplificada

Clientes novos agora entram em um estado inicial de duas opções:

- `1️⃣ Agendamento`
- `2️⃣ Menu`

Saudações curtas e primeiro contato não caem mais na coleta de nome.

### 2. Remoção do nome obrigatório no início

O fluxo de onboarding antigo deixou de ser o caminho padrão para novos clientes.

Também foi adicionado um ajuste de compatibilidade para sessões antigas que ainda estavam em `coletar_nome`, redirecionando-as para o novo início simplificado.

### 3. Primeiro agendamento sem PIN/senha

No primeiro agendamento:

- o bot não pede mais confirmação de nome
- o bot não pede mais confirmação manual de WhatsApp
- o bot não pede mais PIN/senha
- o bot salva um customer mínimo automaticamente

Quando não há nome disponível, é usado o fallback:

- `Cliente WhatsApp`

Esse fallback evita interromper o fluxo e mantém o agendamento com `customer_name` consistente.

### 4. Customer mínimo por WhatsApp

No primeiro agendamento, quando necessário, o bot cria/atualiza um customer mínimo com:

- `phone_id`
- nome fallback simples
- `whatsapp` derivado do número atual, quando disponível
- metadado simples de confirmação do WhatsApp

## O que ficou fora de escopo

- A opção `7` Área do Cliente continua como está.
- A autenticação atual da Área do Cliente não foi alterada.
- O caminho inconsistente de `area_cliente` continua pendente para a Fase 2.

## Arquivos alterados

- `bot/src/handlers/messageHandler.js`
- `bot/src/__tests__/messageHandler.quickEntry.test.js`
- `bot/src/__tests__/messageHandler.multiBooking.test.js`
- `docs/simplified-initial-customer-flow-2026-07-01.md`

## Testes executados

### Validações que passaram

- `docker compose build bot`
- `docker compose run --rm bot node --test src/__tests__/messageHandler.quickEntry.test.js src/__tests__/messageHandler.multiBooking.test.js`

Resultado:

- `40` testes executados
- `40` passaram
- `0` falharam

### Validação ampla do bot

Executado:

- `docker compose run --rm bot npm test`

Resultado:

- `59` testes passaram
- `3` falharam

Falhas encontradas:

- `src/__tests__/availabilityService.test.js`
  - `closed professional is excluded from saturday availability and no slot starts before company opening of available professional`
  - `professional partial weekday hours are intersected with company hours`
  - `available professionals for date exclude staff with explicit saturday day off`

Observação:

- essas falhas estão fora do escopo desta Fase 1
- nenhum arquivo de `AvailabilityService` foi alterado nesta implementação

## Validação ampla e falhas preexistentes

- o build do bot passou com `docker compose build bot`
- os testes direcionados da Fase 1 passaram com `40/40` em `docker compose run --rm bot node --test src/__tests__/messageHandler.quickEntry.test.js src/__tests__/messageHandler.multiBooking.test.js`
- a suite ampla do bot já registrada nesta fase falhou por `3` testes em `src/__tests__/availabilityService.test.js`
- a execução isolada de `docker compose run --rm bot node --test src/__tests__/availabilityService.test.js` reproduziu exatamente essas `3` falhas
- `availabilityService` não foi alterado nesta branch
- as falhas foram tratadas como preexistentes e fora do escopo da simplificação de onboarding
- recomendação: abrir uma fase separada para disponibilidade, se necessário

## Riscos

- clientes sem nome válido não entram no quick-entry de cliente cadastrado, porque agora o fallback pode ser `Cliente WhatsApp`
- sessões antigas em `coletar_nome` passam a cair no novo início simplificado, o que é desejado para reduzir fricção, mas muda a experiência de quem estava preso no onboarding anterior
- a Área do Cliente continua com a arquitetura atual e não foi tratada nesta fase

## Pendência da Fase 2

Fica pendente para a próxima fase:

- Área do Cliente por WhatsApp sem senha
- mostrar apenas agendamentos vigentes
- LGPD simples
- unificar entrada numérica e intenção `area_cliente`
- corrigir a inconsistência atual entre opção `7` e o caminho por intenção `area_cliente`
