# CASE STUDY — VKBot

## Resumo Executivo

VKBot é uma plataforma de gestão e atendimento para barbearias que integra WhatsApp, agendamento, gestão operacional, financeiro, notificações em tempo real e automação de processos.

O projeto nasceu da necessidade de reduzir atividades manuais da operação diária da barbearia, centralizando atendimento, agenda, profissionais e indicadores em uma única solução.

Atualmente o sistema opera com arquitetura própria, painel administrativo, API dedicada, banco de dados PostgreSQL, integração com WhatsApp e infraestrutura containerizada.

---

# O Problema

Barbearias de pequeno e médio porte frequentemente enfrentam desafios operacionais como:

* Agendamentos realizados manualmente.
* Dependência constante da equipe para responder mensagens.
* Falta de controle centralizado da agenda.
* Dificuldade em acompanhar faturamento e comissões.
* Comunicação ineficiente entre recepção, clientes e profissionais.
* Pouca visibilidade dos indicadores do negócio.

Em muitos casos, o WhatsApp se torna o principal canal de atendimento, mas sem automação suficiente para acompanhar o crescimento da operação.

---

# A Solução

O VKBot foi desenvolvido para atuar como uma camada de automação operacional da barbearia.

A proposta é permitir que o cliente realize grande parte do processo de agendamento diretamente pelo WhatsApp, enquanto a equipe acompanha e administra toda a operação através de um painel web.

A arquitetura foi construída para separar claramente:

* Atendimento conversacional.
* Regras de negócio.
* Gestão administrativa.
* Persistência de dados.
* Infraestrutura.

---

# Arquitetura da Solução

```text
Cliente WhatsApp
        │
        ▼
       Bot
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
 Dashboard Web
```

---

# Principais Funcionalidades

## Atendimento via WhatsApp

O bot conduz o usuário por fluxos estruturados de atendimento.

Recursos:

* Cadastro de clientes.
* Agendamento de horários.
* Escolha de serviços.
* Escolha de profissionais.
* Reagendamento.
* Cancelamento.
* Respostas automáticas.
* Integração com IA para dúvidas e suporte.

---

## Gestão de Agenda

O sistema centraliza os agendamentos da operação.

Recursos:

* Agenda diária.
* Agenda semanal.
* Status de atendimento.
* Confirmação de horários.
* Reagendamento.
* Controle operacional da fila.

---

## Distribuição Inteligente de Clientes

Foi desenvolvido um mecanismo próprio de distribuição de atendimentos denominado "Tanto Faz".

Objetivo:

Distribuir clientes entre profissionais disponíveis de forma equilibrada.

Critérios utilizados:

* Carga atual de atendimentos.
* Estado dos atendimentos do dia.
* Histórico de distribuição.
* Persistência da fila.

Isso reduz concentração excessiva de clientes em apenas um profissional.

---

## Área do Profissional

Foi criada uma interface acessível diretamente pelo WhatsApp.

O profissional pode consultar:

* Agenda do dia.
* Agenda da semana.
* Próximos atendimentos.
* Faturamento diário.
* Faturamento semanal.

Sem necessidade de acesso ao painel administrativo.

---

## Sistema Financeiro

O sistema calcula e consolida indicadores financeiros da operação.

Recursos:

* Faturamento bruto.
* Faturamento líquido.
* Comissão por profissional.
* Ticket médio.
* Controle de serviços.
* Controle de produtos.

---

## Relatórios

O VKBot gera relatórios operacionais e financeiros.

Formatos:

* Visualização em painel.
* Exportação PDF.
* Envio por e-mail.

Informações:

* Atendimentos concluídos.
* Cancelamentos.
* No-show.
* Comissões.
* Faturamento.
* Resumo por profissional.

---

## Notificações Automáticas

Sempre que um agendamento é criado ou alterado:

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

O profissional recebe uma notificação automática contendo os detalhes do atendimento.

---

# Desafios Técnicos

Durante o desenvolvimento foram enfrentados diversos desafios.

## Gestão de Conversas

Foi necessário criar uma estrutura capaz de manter o contexto do usuário durante múltiplas etapas do atendimento.

Exemplos:

* Escolha de serviço.
* Escolha de profissional.
* Escolha de data.
* Escolha de horário.
* Confirmação.

---

## Integração WhatsApp

A comunicação via WhatsApp exige tratamento de:

* Sessões.
* Reconexões.
* Estados temporários.
* Filas de processamento.
* Entrega de notificações.

---

## Consistência Operacional

A agenda da barbearia é tratada como fonte única de verdade.

Isso exigiu mecanismos para evitar:

* Duplicidade de horários.
* Conflitos de atendimento.
* Distribuição incorreta de profissionais.

---

## Evolução Contínua

O sistema foi desenvolvido de forma incremental, mantendo estabilidade operacional enquanto novas funcionalidades eram adicionadas.

---

# Segurança

O projeto adota práticas DevSecOps desde o desenvolvimento.

Controles implementados:

* JWT Authentication.
* Validação com Zod.
* Helmet.
* Rate Limiting.
* CORS Restritivo.
* Criptografia AES-256-GCM.
* Proteção contra Prompt Injection.
* Queries parametrizadas.

---

# Infraestrutura

## Tecnologias

Backend:

* Node.js
* Express

Frontend:

* React
* Vite

Banco:

* PostgreSQL

Bot:

* WhatsApp Web JS

Infraestrutura:

* Docker
* Docker Compose
* GitHub Actions
* Oracle Cloud VPS

---

# Resultados Obtidos

O VKBot evoluiu de um bot simples de atendimento para uma plataforma operacional completa.

Hoje a solução oferece:

* Atendimento automatizado.
* Gestão centralizada.
* Controle financeiro.
* Relatórios operacionais.
* Notificações em tempo real.
* Área exclusiva para profissionais.
* Deploy automatizado.
* Documentação operacional.

---

# Próximos Passos

Evoluções planejadas:

* Nexus (nova arquitetura conversacional).
* Inteligência de negócio.
* Métricas avançadas.
* Dashboards analíticos.
* Relatórios gerenciais.
* Automações adicionais para equipe e clientes.

---

# Conclusão

O VKBot demonstra a construção de uma aplicação completa, cobrindo desde a experiência do usuário até infraestrutura e operação.

Além do desenvolvimento de software, o projeto envolveu arquitetura de sistemas, automação, integração de serviços, modelagem de dados, segurança, observabilidade e processos de entrega contínua.

O resultado é uma plataforma capaz de apoiar a operação diária de uma barbearia enquanto reduz trabalho manual, melhora a experiência do cliente e aumenta a visibilidade operacional do negócio.

