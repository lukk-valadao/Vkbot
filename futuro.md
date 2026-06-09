# Planejamento Futuro

## Central de Inteligencia de Negocio

A Central de Inteligencia deve ser separada do Dashboard Operacional.

- O Dashboard mostra o presente.
- A Central de Inteligencia mostra tendencias, comparacoes e apoio a decisao.

## Objetivo do modulo

Transformar dados de operacao, agenda, financeiro e relacionamento em uma visao gerencial acionavel.

Esse modulo deve responder perguntas como:

- O negocio esta crescendo ou desacelerando?
- Quais profissionais geram mais receita e recorrencia?
- Quais horarios e dias performam melhor?
- Quais servicos sustentam o faturamento?
- Onde existe perda de receita?
- O que deve ser ajustado na operacao?

---

## Blocos da Central de Inteligencia

### 1. Visao Geral do Negocio

**KPIs principais**

- Faturamento do dia
- Faturamento da semana
- Faturamento do mes
- Faturamento do ano
- Atendimentos realizados
- Ticket medio
- Taxa de ocupacao
- Taxa de cancelamento
- Taxa de no-show

**Graficos**

- Evolucao diaria
- Evolucao semanal
- Evolucao mensal

### 2. Performance dos Profissionais

Para cada barbeiro, consolidar:

**Receita**

- faturamento bruto
- faturamento liquido
- comissao gerada

**Producao**

- clientes atendidos
- servicos realizados
- produtos vendidos

**Eficiencia**

- tempo medio de atendimento
- taxa de atraso
- ocupacao da agenda

**Qualidade**

- nota media
- avaliacoes recebidas
- taxa de retorno dos clientes

**Exemplo de leitura**

| Profissional | Receita | Clientes | Nota |
|---|---:|---:|---:|
| Luciano | R$ 8.400 | 112 | 4.9 |
| Davi | R$ 7.950 | 106 | 4.8 |

### 3. Inteligencia de Agenda

**Horarios mais procurados**

Exemplo:

- 10h -> 4%
- 11h -> 9%
- 13h -> 22%
- 14h -> 18%

**Dias da semana**

- Segunda
- Terca
- Quarta
- Quinta
- Sexta
- Sabado

**Visual recomendado**

- mapa de calor por dia e horario

### 4. Servicos

- Mais vendidos
- Receita por servico
- Crescimento por servico
- Taxa de recompra

Exemplos:

- Corte
- Barba
- Combo
- Barboterapia

Exemplo de insight:

- "Combo Total cresceu 23% no ultimo mes."

### 5. Clientes

- Novos clientes
- Clientes recorrentes
- Clientes inativos
- Top clientes
- Frequencia media de retorno

Exemplo de insight:

- "Clientes retornam em media a cada 21 dias."

### 6. Avaliacao Pos Atendimento

Essa e a entrega com melhor relacao impacto x esforco para curto prazo.

**Fluxo sugerido**

Depois que o atendimento for concluido, o WhatsApp envia:

```text
Como foi sua experiencia?

1 ⭐
2 ⭐⭐
3 ⭐⭐⭐
4 ⭐⭐⭐⭐
5 ⭐⭐⭐⭐⭐
```

Depois:

```text
Deseja deixar um comentario?
```

**Tabela sugerida**

`customer_reviews`

**Campos**

- `id`
- `appointment_id`
- `customer_id`
- `professional_id`
- `rating`
- `comment`
- `created_at`

**Com isso o sistema passa a medir**

- nota por profissional
- nota por servico
- nota da empresa
- evolucao da satisfacao

### 7. Financeiro Inteligente

Expandir o financeiro atual com:

- Receita prevista
- Receita realizada
- Receita perdida

**Receita prevista**

Baseada em:

- agenda futura
- taxa historica de comparecimento

**Receita perdida**

Por:

- cancelamento
- no-show

### 8. IA Analista

Essa camada transforma metricas em recomendacoes automaticas.

**Rotina sugerida**

- processamento noturno ou madrugadas
- leitura agregada das metricas do periodo
- geracao de relatorio automatico

**Exemplos de saida**

- "O faturamento cresceu 12% esta semana."
- "Quinta-feira apresentou baixa ocupacao."
- "Luciano teve maior ticket medio."
- "Davi recebeu mais avaliacoes 5 estrelas."
- "O servico Combo Total representa 43% da receita."
- "Recomenda-se criar promocao para horarios entre 15h e 17h."

---

## Fases recomendadas

### Fase 1

Entregar a base gerencial sem depender de IA nem novos fluxos conversacionais complexos.

- KPIs gerais
- Profissionais
- Servicos
- Horarios
- Dias da semana

### Fase 2

Enriquecer a inteligencia com comportamento de clientes e perdas.

- Avaliacao pos atendimento
- Retorno de clientes
- Ticket medio detalhado
- Receita perdida

### Fase 3

Transformar os dados em decisao automatizada.

- IA Analista
- Relatorios automaticos
- Alertas inteligentes
- Recomendacoes operacionais

---

## Notificacao Automatica de Novo Agendamento

Incluir no planejamento da Fase 9 uma rotina para notificar automaticamente o profissional pelo WhatsApp sempre que um novo agendamento for criado para ele.

### Objetivo

Quando um cliente realizar um agendamento e o sistema definir o profissional, seja por escolha direta ou pela opcao "Tanto Faz", o profissional responsavel deve receber uma mensagem automatica no WhatsApp.

### Gatilhos

A notificacao deve ser disparada quando:

1. Um agendamento for criado com profissional explicito.
2. Um agendamento for criado com `professional_preference='any'` e o algoritmo "Tanto Faz" selecionar o profissional.
3. Um walk-in for criado e associado a um profissional.
4. Opcionalmente, quando um agendamento for reagendado para outro horario ou outro profissional.

### Regras de envio

- Enviar somente se o profissional tiver `notify_new_appointments = true`.
- Enviar somente se existir `whatsapp_number` ou `phone` valido cadastrado.
- Nao enviar para agendamentos cancelados.
- Nao enviar antes da confirmacao final do cliente.
- Se o profissional for definido pelo "Tanto Faz", a mensagem deve mostrar o profissional final escolhido, nao "Tanto faz".
- Evitar envio duplicado para o mesmo agendamento.

### Mensagem sugerida para novo agendamento

```text
💈 Novo agendamento confirmado!

Cliente: {{customer_name}}
Servico: {{service_name}}
Data: {{appointment_date}}
Hora: {{appointment_time}}
Valor: R$ {{price}}

Origem: {{source}}
Preferencia: {{professional_preference}}

Digite /pro para ver sua agenda.
```

### Mensagem sugerida para reagendamento

```text
🔄 Agendamento atualizado!

Cliente: {{customer_name}}
Servico: {{service_name}}
Nova data: {{appointment_date}}
Novo horario: {{appointment_time}}

Digite /pro para ver sua agenda.
```

---

## Próximos passos imediatos

1. Resolver `No LID for user`.
2. Validar envio real ao profissional.
3. Confirmar status `sent` para:
   - `new_appointment`
   - `rescheduled_appointment`
4. Implementar normalização de WhatsApp.
5. Implementar impressão térmica via agente local.
6. Evoluir Central de Inteligência Operacional.

---

## Mapeamento sem implementacao

Nesta etapa, nao implementar codigo. Apenas mapear arquitetura, integracoes, regras e ordem ideal.

### Pontos de integracao

Mapear principalmente em `server.js`:

- criacao de agendamento
- criacao de walk-in
- futuro fluxo de reagendamento

O ponto de chamada deve acontecer somente depois que o agendamento estiver efetivamente confirmado e persistido.

### Servico responsavel

Nome sugerido:

`ProfessionalAppointmentNotificationService`

**Responsabilidades**

- receber o agendamento criado
- buscar profissional
- validar numero de destino
- validar `notify_new_appointments`
- montar mensagem
- chamar provider de envio WhatsApp
- registrar tentativa de envio
- evitar duplicidade

### Provider

A rotina deve respeitar o provider atual:

- `mock`
- `disabled`
- `whatsapp`

**Regra operacional**

Em ambiente de teste, nao enviar mensagens reais fora da allowlist.

### Persistencia de log

Avaliar criacao ou reaproveitamento de tabela para registrar notificacoes.

**Campos sugeridos**

- `id`
- `appointment_id`
- `professional_id`
- `type`
- `channel`
- `recipient`
- `status`
- `payload`
- `error_message`
- `sent_at`
- `created_at`

**Tipos possiveis**

- `new_appointment`
- `rescheduled_appointment`
- `cancelled_appointment`

**Status possiveis**

- `pending`
- `sent`
- `failed`
- `skipped`

### Anti-duplicidade

Garantir que o mesmo agendamento nao dispare multiplas mensagens do tipo `new_appointment` para o mesmo profissional.

Pode ser feito por:

- `UNIQUE(appointment_id, professional_id, type)`
- ou checagem logica antes do envio

### Payload minimo do servico

O servico deve receber ou compor um payload com:

- `appointment_id`
- `professional_id`
- `professional_name`
- `customer_name`
- `service_name`
- `appointment_date`
- `appointment_time`
- `price`
- `source`
- `professional_preference`
- `status`

### Testes obrigatorios

1. Agendamento com profissional explicito envia mensagem ao profissional.
2. Agendamento com "Tanto Faz" envia mensagem ao profissional selecionado.
3. Profissional sem WhatsApp cadastrado nao gera erro no fluxo.
4. `notify_new_appointments = false` nao envia mensagem.
5. Provider `disabled` nao envia mensagem real.
6. Provider `mock` registra ou simula envio.
7. Nao ha envio duplicado para o mesmo agendamento.
8. Agendamento cancelado nao dispara notificacao de novo agendamento.
9. Reagendamento, se implementado, envia mensagem de atualizacao.

### Riscos principais

- envio duplicado por retry ou reprocessamento
- notificacao antes do commit final do agendamento
- numero invalido ou incompleto no cadastro do profissional
- divergencia entre provider real e ambiente de teste
- reagendamento disparando mensagem de novo agendamento por engano
- dependencia forte de `server.js` sem camada de servico dedicada

### Ordem ideal de implementacao

1. Mapear pontos de criacao e confirmacao de agendamento.
2. Definir contrato do `ProfessionalAppointmentNotificationService`.
3. Definir log de notificacao e estrategia anti-duplicidade.
4. Implementar provider `mock` e `disabled` primeiro.
5. Integrar agendamento explicito.
6. Integrar fluxo `professional_preference='any'`.
7. Integrar walk-in.
8. Adicionar testes automatizados.
9. Avaliar reagendamento como extensao controlada.

---

## Recomendacao geral

Prioridade alta:

- Avaliacao pos atendimento
- KPIs gerenciais da Central de Inteligencia
- Logs e desenho da notificacao automatica de profissionais

Prioridade media:

- Receita prevista
- Receita perdida
- Retorno de clientes

Prioridade estrategica:

- IA Analista
- Recomendacoes automaticas
- Alertas acionaveis para baixa ocupacao, queda de receita e oportunidades de promocao
