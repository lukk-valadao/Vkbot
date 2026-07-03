# Customer Area Without Password — 2026-07-02

## Problema observado

A Fase 1 removeu a criacao obrigatoria de PIN/senha no primeiro agendamento, mas a opcao `7` do menu principal ainda dependia de `customers.password_hash`.

Com isso, a `Area do Cliente` ficou desalinhada com o onboarding novo:

- clientes novos podiam concluir o primeiro agendamento sem senha
- a opcao `7` ainda exigia senha
- a experiencia ficava inconsistente com o modelo de atendimento por WhatsApp

## Bypass/inconsistencia encontrada

Havia dois caminhos diferentes para `area_cliente`:

- a opcao numerica `7` em `bot/src/handlers/messageHandler.js`
- a intent/action `area_cliente` resolvida no bloco de intencoes

O caminho numerico exigia `password_hash` e mostrava `Area Segura`, enquanto o caminho por intent podia cair em outro fluxo sem passar pelo mesmo controle. Isso criava um comportamento desigual para a mesma funcionalidade.

## Decisao de produto

Substituir a `Area do Cliente` autenticada por senha por uma area simples, limitada e identificada pelo WhatsApp atual da conversa.

Escopo deliberadamente limitado:

- mostrar apenas agendamentos ativos
- mostrar um texto simples de privacidade
- nao expor dados financeiros
- nao expor historico completo
- nao permitir consulta por outro telefone, nome digitado ou senha

## Comportamento antigo

- opcao `7` exigia `password_hash`
- o bot enviava `Area Segura`
- o cliente precisava digitar senha/PIN
- o submenu incluia `Meus Dados`, `Meus Agendamentos`, `Privacidade (LGPD)` e troca de senha
- o fluxo antigo ainda mantinha estados como `autenticacao_area_cliente` e `trocando_senha_*`

## Comportamento novo

Agora, quando o cliente digita `7` ou quando a intent/action resolve para `area_cliente`, o bot abre o mesmo fluxo simples:

```text
Area do Cliente 👤

Aqui voce pode consultar seus agendamentos ativos vinculados a este WhatsApp.

1 - Meus agendamentos ativos
2 - Privacidade
0 - Voltar ao menu
```

No novo fluxo:

- nao aparece `Area Segura`
- nao aparece `senha de acesso`
- nao aparece `PIN`
- nao existe troca de senha
- nao existe criacao de senha
- nao existe `Meus Dados` nesta fase

## Arquivos alterados

- `bot/src/handlers/messageHandler.js`
- `bot/src/services/DatabaseService.js`
- `bot/src/__tests__/messageHandler.customerArea.test.js`

## Como a identificacao por WhatsApp funciona

O fluxo consulta o identificador atual da conversa (`msg.from`) e usa esse `phone_id` como chave de busca.

O caminho de leitura dos agendamentos ativos usa:

- `DatabaseService.getUserActiveAppointments(phone_id)`

Sem perguntar:

- outro telefone
- nome do cliente
- email
- senha

## Dados exibidos

Para cada agendamento ativo, a area simples exibe apenas:

- servico
- profissional
- data
- hora
- status

## Dados evitados

O novo fluxo evita exibir:

- senha
- PIN
- troca de senha
- dados financeiros
- historico completo
- consulta de terceiros
- dados buscados por nome digitado

## Caminhos unificados

Os seguintes caminhos agora caem no mesmo fluxo simples:

- opcao numerica `7`
- `action === 'area_cliente'`
- `itemMenu?.node === 'area_cliente'`

## Testes criados/alterados

Teste novo criado:

- `bot/src/__tests__/messageHandler.customerArea.test.js`

Cobertura adicionada:

- opcao `7` abre a area simples
- opcao `7` nao mostra `Area Segura`
- opcao `7` nao pede senha/PIN
- intent/action `area_cliente` abre o mesmo fluxo
- opcao `1` lista apenas agendamentos ativos do WhatsApp atual
- opcao `2` mostra privacidade
- opcao `0` volta ao menu
- `/pro` permanece preservado

Cobertura relevante preservada:

- `bot/src/__tests__/messageHandler.multiBooking.test.js`
- `bot/src/__tests__/messageHandler.quickEntry.test.js`
- `bot/src/__tests__/messageHandler.professionalArea.test.js`

## Validacoes executadas

Validacoes direcionadas planejadas/executadas nesta etapa:

- `docker compose build bot`
- testes focados da Area do Cliente
- regressao de quick entry
- regressao de multi-booking
- regressao do fluxo `/pro`

## Riscos

- estados antigos da area autenticada continuam no codigo por seguranca, mas deixaram de ser o caminho principal
- ainda existe codigo legado de senha/PIN para clientes em blocos antigos; ele foi retirado do caminho novo, nao removido
- se houver sessoes antigas persistidas em estados legados, o comportamento ainda pode depender do ponto em que a sessao antiga parou

## Pendencias futuras

- decidir se os estados legados de senha da Area do Cliente podem ser removidos em uma fase posterior
- avaliar se vale limpar ou migrar sessoes antigas persistidas relacionadas ao fluxo legado
- definir se a area simples deve futuramente permitir edicao de dados com outra camada de verificacao
- avaliar uma futura consulta de historico parcial sem abrir superficie de risco
