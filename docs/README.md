# Documentação VKBot

Este diretório serve como a Central de Documentação do ecossistema VKBot. Aqui você encontrará os guias necessários para operar o sistema, compreender os fluxos de atendimento, consultar o planejamento e revisar o histórico de alterações.

---

## 📖 Caso de Estudo

* **[CASE_STUDY_VKBOT.md](CASE_STUDY_VKBOT.md)**
  Estudo de caso detalhado abordando a visão de negócios do projeto VKBot: o problema, a solução, os desafios técnicos enfrentados, práticas de DevSecOps aplicadas e resultados operacionais alcançados.

---

## 🛠️ Operação

* **[OPERACAO_E_DESENVOLVIMENTO.md](OPERACAO_E_DESENVOLVIMENTO.md)**
  Guia centralizado contendo a arquitetura de serviços do projeto, a configuração do ambiente de desenvolvimento local (Docker Compose), procedimentos de deploy automatizado via GitHub Actions na VPS da Oracle, rotinas de backup e diretrizes de troubleshooting de infraestrutura.
* **[operations/current-state.md](operations/current-state.md)**
  Estado operacional consolidado do projeto, incluindo branches oficiais, commit promovido, endpoints publicos, servicos Docker conhecidos e observacoes criticas para evitar reinicio indevido do bot.
* **[operations/deploy-runbook.md](operations/deploy-runbook.md)**
  Runbook objetivo para deploy oficial via `production`, deploys cirurgicos por servico e validacoes HTTP/publicas apos o GitHub Actions.
* **[operations/deploy-history.md](operations/deploy-history.md)**
  Registro do ciclo de deploy que promoveu `a474df7`, incluindo o deploy cirurgico da API, a promocao de `production`, o Actions bem-sucedido e a divergencia temporaria de bundle publico.
* **[DEPLOY_ROTEIRO.md](../DEPLOY_ROTEIRO.md)** (Raiz)
  Instruções detalhadas passo a passo sobre o processo de implantação e subida de novas versões em produção na VPS.

---

## 🤖 Atendimento

* **[ARQUITETURA_DO_ATENDIMENTO.md](ARQUITETURA_DO_ATENDIMENTO.md)**
  Mapeamento detalhado e aprofundado do fluxo de mensagens (`messageHandler`). Explica a máquina de estados conversacional, o tratamento inteligente de novos clientes (registro pós-agendamento) e clientes cadastrados, os menus numéricos, a entrada e regras da IA (prevenção de alucinações), comandos profissionais `/pro`, canal de notificações e pontos de atenção de segurança do bot.

---

## 📅 Planejamento

* **[futuro.md](../futuro.md)** (Raiz)
  Planejamento estratégico do ecossistema, contendo ideias de novas integrações, evoluções na arquitetura conversacional (projeto Nexus), relatórios gerenciais e melhorias de observabilidade e usabilidade.
* **[roadmap/pending-implementation.md](roadmap/pending-implementation.md)**
  Pendencias operacionais e tecnicas abertas apos o ciclo de deploy, com foco em validacao pos-deploy, risco do bot e separacao de ambientes.

---

## 📜 Histórico e Implementações

* **[registro-2026-06-02.md](registro-2026-06-02.md)**
  Registro de avanços focado na implementação da tabela de notificações de profissionais (`appointment_notifications`), endpoint interno de integração do bot, correção do estado de prontidão (`botReady`) e resolução de fila real.
* **[registro-2026-05-29.md](registro-2026-05-29.md)**
  Notas de diagnóstico relacionadas a queries no banco de dados e problemas operacionais de atendimentos concluídos.
* **[daily_report_email_implement.md](../daily_report_email_implement.md)** (Raiz)
  Histórico do desenvolvimento e arquitetura do módulo de envio de relatórios diários de fechamento por e-mail.
* **[print_button_implement.md](../print_button_implement.md)** (Raiz)
  Documentação e análise da implementação do botão de impressão e renderização de comprovantes térmicos no frontend para agendamentos finalizados.
* **[changelog.md](../changelog.md)** (Raiz)
  Linha do tempo contendo todas as alterações de código, correção de bugs e novas funcionalidades aplicadas no projeto.
* **[implementos-shadowsec.md](../implementos-shadowsec.md)** (Raiz)
  Registros e guias sobre melhorias secundárias, automação local de rotinas e notas de segurança.
