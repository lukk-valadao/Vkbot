Escopo futuro:

Relatório por período
Relatório diário da barbearia
Relatório individual por profissional
PDF anexado
Envio manual por botão
Envio automático após 20h, horário de Brasília
Controle para não enviar duplicado
Logs de envio

A ordem segura seria:

1. Serviço que gera dados do relatório
2. Endpoint de preview JSON
3. PDF
4. Envio manual por email
5. Agendamento diário depois das 20h
6. Relatório individual por profissional

Minha sugestão para o Daily Report V1 seria:

Relatório da Barbearia (20h)

Resumo Executivo

Data: 09/06/2026

Atendimentos concluídos: 18
Agendamentos futuros: 7
Cancelamentos: 2
No-show: 1

Faturamento bruto: R$ 1.420,00
Comissões: R$ 610,00
Líquido da barbearia: R$ 810,00
Equipe
Luciano
Atendimentos: 9
Faturamento: R$ 720,00
Comissão: R$ 360,00

Davi
Atendimentos: 7
Faturamento: R$ 560,00
Comissão: R$ 280,00
Serviços mais vendidos
1. Corte ............. 8
2. Corte + Barba ..... 5
3. Barba ............. 3
Produtos vendidos
Pomada ............... 4
Gel Boy .............. 2
Próximo dia
Agendamentos amanhã: 12

08:00 Luciano
09:00 Davi
09:30 Luciano
...
Alertas
⚠ 2 cancelamentos hoje
⚠ 1 profissional sem atendimento após 16h
⚠ Ticket médio caiu 8%
Relatório Individual do Profissional

Cada profissional recebe somente seus dados.

Exemplo Luciano:

Resumo do dia

Atendimentos: 9
Faturamento: R$ 720,00
Comissão: R$ 360,00

Serviços realizados:
- Corte: 5
- Corte + Barba: 3
- Barba: 1

Próximos agendamentos:
10/06 08:00
10/06 09:30
10/06 11:00
PDF

O PDF pode ficar bonito porque vocês já têm praticamente todos os dados:

Logo da barbearia
Data do relatório
KPIs
Equipe
Serviços
Produtos
Agenda futura
Rodapé
Evolução futura (V2)

Quando o sistema amadurecer:

Ticket médio
Horário mais movimentado
Taxa de ocupação
Retorno de clientes
Novos clientes
Clientes recorrentes
Tempo médio de atendimento
Produtividade por profissional
Ranking semanal
Ranking mensal
Minha recomendação

O primeiro envio automático às 20h deveria conter:

Resumo executivo
Equipe
Financeiro
Agenda de amanhã

e ser enviado para:

Administrador da barbearia (relatório completo)
Profissionais (apenas seus próprios números)

Isso já gera valor operacional imediato sem virar um relatório gigante que ninguém lê.

Fase 1, plano oficial

Criar:

daily_report_email_implement.md

Com escopo:

relatório diário da barbearia
relatório individual por profissional
envio manual primeiro
envio automático depois das 20h
PDF depois do JSON validado
Fase 2, serviço de dados do relatório

Criar backend puro:

api/src/services/dailyReportService.js

Ele deve gerar JSON com:

data
atendimentos concluídos
cancelados
no-show
faturamento bruto
comissões
líquido da barbearia
resumo por profissional
serviços vendidos
produtos vendidos
agenda de amanhã
alertas simples

Sem email. Sem PDF. Só dados.

Fase 3, endpoint de preview

Criar:

GET /api/reports/daily?date=YYYY-MM-DD
GET /api/reports/daily?from=YYYY-MM-DD&to=YYYY-MM-DD

Objetivo: validar o relatório no navegador/Postman/curl antes de enviar.

Fase 4, tela/admin de relatório

No frontend:

Relatórios
  selecionar data/período
  gerar preview
  ver resumo

Ainda sem enviar email.

Fase 5, gerar PDF

Criar serviço:

api/src/services/reportPdfService.js

PDF com:

nome da barbearia
data/período
resumo financeiro
profissionais
serviços/produtos
agenda futura
rodapé
Fase 6, envio manual por email

Criar:

api/src/services/emailService.js

Endpoint:

POST /api/reports/daily/send-email

Primeiro envia para admin. Só manual.

Fase 7, relatório individual dos profissionais

Cada profissional recebe só o próprio resumo:

atendimentos
serviços feitos
valor produzido
comissão estimada
próximos agendamentos
Fase 8, envio automático às 20h

Adicionar rotina agendada:

todo dia útil/trabalhado
após 20:00
horário America/Sao_Paulo
gerar relatório
enviar
registrar log
não enviar duplicado
Fase 9, logs e auditoria

Criar controle:

report_email_logs
status: pending/sent/failed/skipped
date
recipient
type: admin/professional
error_message
sent_at

Minha ordem segura:

1. JSON
2. Preview
3. PDF
4. Envio manual
5. Envio automático