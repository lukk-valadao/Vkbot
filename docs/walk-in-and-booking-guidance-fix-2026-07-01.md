# Fix - Walk-in and Booking Guidance

Data: 2026-07-01

## Problemas tratados

Esta rodada tratou dois ajustes pequenos e isolados:

1. Bot WhatsApp
- faltava um aviso claro antes da primeira pergunta do agendamento
- o objetivo era orientar o cliente a responder apenas com o numero da opcao

2. Atendimento Avulso / Walk-in
- o endpoint `POST /api/attendance-queue/walk-in` estava exigindo disponibilidade formal de grade
- isso bloqueava atendimento de balcao com erro:
  - `Professional unavailable for the requested date/time`

## Decisao de produto

### Bot

Adicionar um aviso unico no inicio central do fluxo de agendamento:

`Este é um agendamento automático 🤖`
`Para evitar erro, responda apenas com o número da opção desejada.`

Regra adotada:

- o aviso aparece antes de `Qual serviço você deseja?`
- aparece uma vez por inicio de agendamento
- nao reaparece nos reenvios internos da etapa de servico

### Walk-in

Aplicada a Opcao B da analise:

- walk-in nao exige que o horario atual exista na grade formal
- walk-in valida apenas conflito real de agenda no intervalo calculado
- agendamentos normais continuam usando a validacao formal existente

## Arquivos alterados

- `bot/src/handlers/messageHandler.js`
- `bot/src/__tests__/messageHandler.quickEntry.test.js`
- `api/src/server.js`
- `api/src/services/appointmentAvailabilityService.js`
- `api/src/__tests__/appointmentAvailabilityService.test.js`
- `api/src/__tests__/walkInRoute.test.js`
- `docs/walk-in-and-booking-guidance-fix-2026-07-01.md`

## Aviso adicionado ao bot

Ponto de insercao:

- `bot/src/handlers/messageHandler.js`
- funcao `_startBookingFlow(...)`

Comportamento:

- qualquer entrada que inicie agendamento pelo caminho central agora recebe o aviso antes da lista de servicos
- o reenvio interno de `Qual serviço você deseja?` por resposta invalida nao repete o aviso

### Ajuste posterior para quick entry / cliente recorrente

Apos o primeiro rebuild foi observado um gap:

- o caminho de cliente recorrente via `quick entry`
- resposta `1 - Sim`
- com ultimo profissional valido

nao passava por `_startBookingFlow(...)`.

Por isso foi feito um ajuste pequeno adicional:

- centralizacao do texto em helper local
- reaproveito do mesmo aviso em `quick_professional_preference`

Com isso, o aviso agora aparece tambem:

- antes de `Seu último atendimento foi com...`
- quando o cliente recorrente escolhe iniciar agendamento pelo quick entry

Sem mudar:

- a regra de walk-in
- a repeticao do aviso em etapas seguintes
- o reenvio interno da etapa de servico

## Nova regra de walk-in

Ponto principal:

- `api/src/server.js`
- endpoint `POST /api/attendance-queue/walk-in`

Suporte novo:

- `api/src/services/appointmentAvailabilityService.js`
- helper `getProfessionalsWithoutAppointmentConflictForInterval(...)`

Regra aplicada:

- para profissional explicito:
  - precisa existir e estar ativo
  - nao precisa ter slot formal na grade
  - precisa nao ter conflito real com outro atendimento ativo no intervalo

- para `Tanto faz`:
  - considera profissionais ativos
  - filtra apenas quem nao tem conflito real no intervalo
  - usa o rodizio existente sobre esse conjunto elegivel

Mantido como antes:

- `source = 'walk_in'`
- `origin = 'walk_in'`
- `status = 'waiting'`
- notificacoes existentes para profissional
- `POST /api/appointments` sem alteracao de regra

## Status considerados bloqueantes

Para conflito real do walk-in, foram considerados:

- `scheduled`
- `confirmed`
- `waiting`
- `calling`
- `in_progress`

## Impacto em agendamentos normais

Baixo e isolado.

O endpoint normal:

- `POST /api/appointments`

continua usando a validacao formal de disponibilidade via grade e horarios.

Nao houve alteracao na regra do agendamento comum.

## Testes executados

### Bot

- `docker compose build bot`
- `docker compose run --rm bot node --test src/__tests__/messageHandler.quickEntry.test.js src/__tests__/messageHandler.multiBooking.test.js`

Resultado:

- `42` testes executados
- `42` passaram
- `0` falharam

### Bot apos ajuste de quick entry

- `docker compose build bot`
- `docker compose run --rm bot node --test src/__tests__/messageHandler.quickEntry.test.js src/__tests__/messageHandler.multiBooking.test.js`

Resultado:

- validacoes direcionadas executadas novamente apos o ajuste do quick entry
- foco no caminho `quick_confirm_service -> quick_professional_preference`

### API

- `docker compose build api`
- `docker compose run --rm api node --test src/__tests__/appointmentAvailabilityService.test.js src/__tests__/walkInRoute.test.js`

Resultado:

- `13` testes executados
- `13` passaram
- `0` falharam

### Validacao complementar da fila

- `docker compose run --rm api node --test src/__tests__/queueService.test.js`

Resultado observado no bloco combinado com a fila:

- `queueService.test.js` passou
- `queue.integration.test.js` nao executou no container de producao da API por ausencia do modulo `pg-mem` na imagem runtime

Leitura:

- isso apareceu como limitacao do ambiente de teste da imagem de producao
- nao como regressao funcional desta alteracao

### Falhas preexistentes fora do escopo

- `docker compose run --rm bot node --test src/__tests__/availabilityService.test.js`

Resultado:

- `1` teste passou
- `3` testes falharam

Falhas:

- `closed professional is excluded from saturday availability and no slot starts before company opening of available professional`
- `professional partial weekday hours are intersected with company hours`
- `available professionals for date exclude staff with explicit saturday day off`

Observacao:

- essas falhas permanecem fora do escopo desta rodada
- nao houve alteracao em `bot/src/services/AvailabilityService.js`
- nao houve alteracao em `bot/src/__tests__/availabilityService.test.js`

## Riscos

- o walk-in continua dependendo de profissionais `active = true`
- o walk-in agora ignora grade formal, entao a protecao passa a ser conflito real de agenda, nao horario comercial configurado
- se a operacao desejar bloquear tambem janelas administrativas manuais, isso exigira regra futura especifica para `blocked_slots`
- `queue.integration.test.js` segue dependente de ambiente com `pg-mem` disponivel

## Proximos passos

- validar manualmente no WhatsApp se o aviso aparece uma unica vez no inicio do agendamento
- validar manualmente no painel `/appointments`:
  - atendimento avulso com barbeiro explicito sem conflito
  - atendimento avulso com barbeiro em conflito real
  - atendimento avulso com `Tanto faz`
- se necessario, abrir uma rodada separada para:
  - compatibilizar `queue.integration.test.js` com a imagem de runtime da API
  - tratar as 3 falhas preexistentes de `bot/src/__tests__/availabilityService.test.js`
