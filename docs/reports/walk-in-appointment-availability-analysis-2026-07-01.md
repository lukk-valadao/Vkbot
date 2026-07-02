# Analise - Walk-in Appointment Availability

Data: 2026-07-01

## Problema observado

Foram levantados dois pontos para analise antes de qualquer implementacao:

1. Bot WhatsApp
- antes de iniciar o fluxo de agendamento, falta uma orientacao curta dizendo que o atendimento e automatico e que o cliente deve responder apenas com o numero da opcao

2. Painel / Atendimento Avulso
- em `/appointments`, ao criar um `Atendimento Avulso` / `Cliente de Balcao`, o painel retorna:
  - `Erro ao criar atendimento avulso: Professional unavailable for the requested date/time`

## Fluxo do frontend

### 1. Bot WhatsApp

O inicio real do agendamento converge em um ponto central:

- `bot/src/handlers/messageHandler.js:867-912`
  - `_startBookingFlow(...)`
  - inicializa `estado.fluxo_atual = 'agendamento'`
  - monta e envia a primeira pergunta: `Qual serviço você deseja?`

Entradas que acabam caindo nesse mesmo ponto:

- menu principal: `bot/src/handlers/messageHandler.js:3040-3041`
- saudacao simplificada / opcao `1`: `bot/src/handlers/messageHandler.js:2091-2097`
- outros atalhos internos que reiniciam agendamento

Tambem existe um reenvio local da pergunta de servico quando a resposta do usuario e invalida:

- `bot/src/handlers/messageHandler.js:1057-1062`

### 2. Painel / Atendimento Avulso

O modal fica em:

- `frontend/src/pages/Appointments.jsx:1564-1633`

O envio do formulario fica em:

- `frontend/src/pages/Appointments.jsx:213-248`

Payload enviado pelo frontend:

- `customer_name`
- `customer_phone`
- `service_id`
- `professional_id`
  - `null` quando o usuario escolhe `Tanto faz`
- `professional_preference`
  - `any` quando escolhe `Tanto faz`
  - `explicit` quando escolhe um barbeiro especifico
- `notes: { walk_in: true }`

Observacoes importantes:

- o frontend nao envia `appointment_date`
- o frontend nao envia `appointment_time`
- o frontend nao envia `source` nem `origin`
- o frontend chama `POST /api/attendance-queue/walk-in`
  - `frontend/src/pages/Appointments.jsx:228-231`

## Endpoint/API identificado

Endpoint usado pelo Atendimento Avulso:

- `api/src/server.js:1681-1791`
  - `POST /api/attendance-queue/walk-in`

No backend, esse endpoint:

- carrega o servico pelo `service_id`
- calcula `appointment_date` e `appointment_time` com base no horario atual do servidor
  - `api/src/server.js:1709-1716`
- calcula `end_time` usando `duration_min` do servico
- grava o atendimento na tabela `appointments`
- seta:
  - `source = 'walk_in'`
  - `origin = 'walk_in'`
  - `status = 'waiting'`
  - `phone_id = 'walk_in_phone'`
  - `professional_preference = 'any'` ou `explicit`

Portanto, o fluxo ja diferencia `walk_in` na persistencia, mas nao diferencia na validacao de disponibilidade.

## Backend e regra que gera o erro

O erro exibido pelo painel nasce aqui:

- `api/src/server.js:1747-1755`

Quando ha `professional_id` explicito, o endpoint chama:

- `isSpecificProfessionalAvailableForSlot(...)`
  - importado de `api/src/services/appointmentAvailabilityService.js`

Se retornar `false`, a API responde:

- `Professional unavailable for the requested date/time`

Para o caso `Tanto faz`, o endpoint tambem depende da mesma familia de regra:

- `getAvailableProfessionalsForSlot(...)`
  - `api/src/server.js:1717-1722`
- depois filtra o rodizio usando apenas os candidatos considerados disponiveis

O modulo de disponibilidade da API fica em:

- `api/src/services/appointmentAvailabilityService.js:151-275`

Regras aplicadas hoje nesse modulo:

- usa horario global da empresa (`business_hours`)
- usa `working_hours` explicito do profissional
- faz intersecao entre grade global e grade do profissional
- bloqueia horarios com conflito em `appointments`
- bloqueia horarios com conflito em `blocked_slots`
- considera apenas profissionais `active = true`
- exige que o horario atual calculado para o walk-in exista como slot valido na grade

Conclusao tecnica:

- o atendimento avulso esta sendo validado como se fosse um agendamento normal dependente de slot configurado
- o backend ja sabe que a origem e `walk_in`, mas ignora isso na etapa de validacao

## Relacao ou nao com `availabilityService`

Relacao encontrada:

- o bug do Atendimento Avulso nao usa `bot/src/services/AvailabilityService.js`
- ele usa `api/src/services/appointmentAvailabilityService.js`

Ou seja:

- nao e o mesmo modulo das 3 falhas preexistentes em `bot/src/__tests__/availabilityService.test.js`
- nao ha evidencia de que o erro do painel dependa diretamente dessas 3 falhas

Mas existe parentesco funcional:

- os dois modulos implementam regras muito parecidas
- ambos tratam grade global, grade explicita do profissional, intersecao de horarios e conflitos

Leitura recomendada:

- as 3 falhas preexistentes do bot parecem ser um problema de comportamento do modulo do bot
- o bug do walk-in parece um problema de regra de produto aplicada no modulo da API
- portanto, ha afinidade de dominio, mas nao acoplamento direto nem a mesma superficie de codigo

## Causa provavel

A causa mais provavel e esta combinacao:

1. o frontend cria um atendimento imediato sem pedir data/hora
2. o backend converte isso para `appointment_date/appointment_time = agora`
3. em seguida, o backend exige que esse `agora` caiba em um slot valido da grade
4. se o barbeiro estiver fora da grade configurada, em intervalo quebrado, em horario nao alinhado ao slot, ou sem disponibilidade formal naquele instante, o walk-in e bloqueado

Na pratica, isso conflita com a expectativa de produto para `Atendimento Avulso` / `Cliente de Balcao`, que sugere registro operacional imediato, nao agendamento futuro tradicional.

## Opcoes de correcao

### Opcao A

Atendimento Avulso ignora `appointmentAvailabilityService` e registra o atendimento como realizado/imediato para a fila operacional.

Como funcionaria:

- mantem `status = 'waiting'`
- mantem `source/origin = 'walk_in'`
- aceita o profissional selecionado mesmo fora da grade formal
- valida apenas existencia do profissional e do servico

Vantagens:

- mais alinhada com o conceito de balcao / walk-in
- menor atrito operacional
- nao depende de grade bem configurada no minuto exato

Riscos:

- pode registrar atendimento em horario que o profissional oficialmente estaria indisponivel
- se nao houver checagem complementar, pode gerar sobreposicao real com outro atendimento em andamento

### Opcao B

Atendimento Avulso nao exige grade de disponibilidade, mas valida conflito real de agenda.

Como funcionaria:

- ignora a necessidade de o horario existir como slot configurado
- antes de gravar, valida apenas se ja existe atendimento ativo ou sobreposto para o mesmo profissional naquele intervalo
- continua permitindo atender fora da grade formal, desde que nao haja choque real

Vantagens:

- preserva a natureza operacional do walk-in
- reduz risco de dupla ocupacao
- separa claramente "grade comercial" de "registro operacional"

Riscos:

- exige uma regra nova e explicita para conflito de agenda
- precisa decidir quais status entram no conflito
  - por exemplo: `scheduled`, `confirmed`, `waiting`, `calling`, `in_progress`

### Opcao C

Atendimento Avulso passa a exigir data/hora escolhida e continua usando `appointmentAvailabilityService`.

Como funcionaria:

- o modal deixa de ser "registro imediato"
- o usuario informa data/hora
- o sistema trata quase como um agendamento normal com outra origem

Vantagens:

- reaproveita a regra atual
- menor mudanca conceitual no backend

Desvantagens:

- piora a UX do balcao
- descaracteriza a ideia de atendimento avulso/imediato
- nao resolve o objetivo operacional observado no painel

## Recomendacao

Recomendacao de produto e engenharia:

- seguir com a **Opcao B**

Motivo:

- e a melhor conciliacao entre operacao real e seguranca da agenda
- walk-in deve ser tratado como atendimento imediato
- ao mesmo tempo, ainda vale impedir conflito real de horario para o mesmo profissional
- isso reduz o risco de baguncar fila, comissao e historico, sem prender o balcao a grade comercial formal

Recomendacao secundaria:

- manter `source = 'walk_in'` e `origin = 'walk_in'`
- manter `status = 'waiting'`
- criar regra separada e explicita para walk-in, em vez de ramificar silenciosamente a regra de agendamento normal

## Impacto e riscos

### Risco para agendamentos normais

Baixo, se a regra nova ficar isolada apenas no endpoint:

- `POST /api/attendance-queue/walk-in`

O endpoint normal:

- `POST /api/appointments`
  - `api/src/server.js:1562-1640`

deve continuar usando a validacao atual.

### Risco para agenda do barbeiro

Moderado, se o walk-in simplesmente ignorar tudo.

Por isso a Opcao B e mais segura que a A:

- evita choque real de horario
- ainda permite registro fora da grade formal

### Risco para financeiro e comissoes

Baixo a moderado.

O atendimento avulso entra na mesma tabela `appointments`, com:

- `price`
- `total_price`
- `professional_id`
- `status`

Impacto esperado:

- comissoes e relatorios nao parecem depender de `source = walk_in`
- eles dependem muito mais de `status`, especialmente `completed`

Pontos de atencao:

- um walk-in criado errado ou duplicado pode poluir financeiro quando for concluido
- por isso a checagem de conflito real continua importante

### Risco para relatorios

Baixo.

Pelos servicos atuais:

- relatorios diarios usam `status = 'completed'`
  - `api/src/services/dailyReportService.js:47`
- estatisticas financeiras usam `status IN ('confirmed', 'completed')`
  - `api/src/services/appointmentFinanceApiService.js:179`

Isso sugere que a origem `walk_in` nao quebra relatorio por si so.

### Risco para notificacoes

Baixo.

O walk-in hoje ja dispara notificacao de novo atendimento:

- `api/src/server.js:1779-1782`
- `api/src/services/ProfessionalAppointmentNotificationService.js:77-93`

A mensagem ja inclui a origem:

- `Origem: walk_in`

Se a regra mudar apenas para permitir gravacao correta do walk-in, a notificacao tende a continuar consistente.

## Ajuste do aviso no bot

Texto sugerido:

`Este e um agendamento automatico 🤖`
`Para evitar erro, responda apenas com o numero da opcao desejada.`

### Onde inserir

Melhor ponto de insercao:

- `bot/src/handlers/messageHandler.js:867-912`
  - dentro de `_startBookingFlow(...)`

Motivo:

- e o ponto central de entrada do agendamento
- atende menu principal, saudacao simplificada e atalhos que chamam o mesmo fluxo
- evita espalhar o aviso em todas as etapas

### Risco de repeticao

Se o aviso for inserido apenas em `_startBookingFlow(...)`:

- ele aparece uma vez por inicio de agendamento
- nao precisa reaparecer em escolha de profissional, data, horario e confirmacao

Ponto de atencao:

- existe reenvio da pergunta de servico em `bot/src/handlers/messageHandler.js:1057-1062`
- nesse reenvio, o ideal e **nao repetir** o aviso automatico
- assim o usuario recebe a orientacao no inicio, mas nao e castigado com a mesma mensagem a cada erro de digitacao

### Teste necessario

Cobertura minima recomendada:

- primeiro inicio de agendamento envia aviso + pergunta de servico
- opcao `1` da saudacao simplificada tambem envia aviso + pergunta de servico
- menu principal opcao `1` tambem envia aviso + pergunta de servico
- resposta invalida na etapa de servico reenvia apenas a pergunta/lista, sem repetir o aviso

## Testes necessarios

Antes de implementar, os testes mais importantes seriam:

### Walk-in

- criar walk-in com barbeiro explicito fora da grade formal, mas sem conflito real
  - deve passar, se a decisao for Opcao B
- criar walk-in com barbeiro explicito em conflito com atendimento ativo
  - deve falhar
- criar walk-in com `Tanto faz`
  - deve escolher profissional elegivel sem depender de slot formal
- garantir persistencia de:
  - `source = walk_in`
  - `origin = walk_in`
  - `status = waiting`
- garantir que a fila em `/api/attendance-queue/today` continua exibindo o item como avulso

### Bot

- inicio de agendamento envia o aviso automatico uma unica vez
- reenvios internos de etapa nao repetem o aviso
- fluxo normal de agendamento continua intacto

## Decisao pendente

Decisao pendente antes de codar:

1. confirmar a regra de produto para walk-in
   - recomendacao: Opcao B

2. confirmar a UX do bot
   - recomendacao: inserir o aviso apenas no primeiro envio de `_startBookingFlow(...)`

3. decidir se a validacao de conflito do walk-in deve considerar estes status como bloqueantes:
   - `scheduled`
   - `confirmed`
   - `waiting`
   - `calling`
   - `in_progress`

## Resumo executivo

- o bug do Atendimento Avulso nao parece ser regressao das 3 falhas preexistentes de `bot/src/__tests__/availabilityService.test.js`
- ele nasce em outro modulo:
  - `api/src/services/appointmentAvailabilityService.js`
- a causa provavel e usar validacao de slot formal para um fluxo operacional imediato
- a melhor correcao proposta e:
  - **Opcao B: walk-in com validacao de conflito real, sem exigir grade formal**
- para o bot, o aviso automatico deve entrar no inicio central do fluxo:
  - `bot/src/handlers/messageHandler.js:867-912`
  - sem repetir no reenvio de etapas
