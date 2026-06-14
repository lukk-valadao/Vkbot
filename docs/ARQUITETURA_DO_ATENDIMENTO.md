# Análise do Fluxo de Atendimento do WhatsApp (`messageHandler`)

Este documento apresenta o mapeamento detalhado da lógica de conversação do bot do WhatsApp do projeto. A análise foi realizada com base no código-fonte do manipulador de mensagens, serviços auxiliares de banco de dados, agendamento, inteligência artificial e scripts de inicialização de infraestrutura.

---

## 1. Visão Geral da Arquitetura do Atendimento

O fluxo de processamento de mensagens recebidas segue uma arquitetura modular baseada em eventos, linearidade de processamento por usuário e carregamento dinâmico de configurações.

```mermaid
graph TD
    A[WhatsApp Web Client] -->|client.on message| B[bot/index.js]
    B -->|Forward message| C[MessageHandler.process]
    C -->|Queue Promise per user| D[MessageHandler._processInternal]
    D -->|1. Check PromptGuard| E[PromptGuard]
    D -->|2. Load Session State| F[DatabaseService.getSession]
    D -->|3. Match Global Commands / Intents| G{Routing Logic}
    G -->|Match active flow| H[processarFluxo / _processBookingFlow]
    G -->|Match numeric option| I[Execute Menu Action]
    G -->|No match / Fallthrough| J[AIService / Fallback]
    D -->|4. Save Session State| K[DatabaseService.saveSession]
```

### Componentes Principais
1. **Entrypoint (`bot/index.js`)**: Ouve o evento `message` do cliente WhatsApp (`whatsapp-web.js`) e repassa a mensagem ao `MessageHandler.process()`. Também gerencia o canal interno HTTP (`POST /internal/professional-notifications`) usado pelo backend para notificar profissionais sobre novos agendamentos ou reagendamentos.
2. **Fila Sequencial por Usuário (`MessageHandler.process`)**: Utiliza um dicionário de Promises em memória (`filas_processamento`) indexado pelo `userId` (número do WhatsApp). Isso garante linearidade de processamento por usuário, impedindo problemas de concorrência ou condições de corrida se o cliente enviar várias mensagens consecutivas rapidamente.
3. **Gerenciador de Estado**: O estado do usuário é armazenado de forma híbrida: em RAM durante a transição imediata e serializado no PostgreSQL na tabela `sessions` via `DatabaseService.saveSession()`. O campo `contexto` (JSON) é criptografado utilizando `SessionEncryption` caso uma chave simétrica esteja ativa.
4. **Carregamento Dinâmico de Configurações (`ConfigLoader`)**: As configurações da barbearia (menus, preços, prompts da IA, gatilhos de NLP) são carregadas da tabela PostgreSQL `settings`. O bot recarrega essas informações automaticamente a cada 5 minutos ao receber uma nova mensagem, permitindo alterações em tempo real via Dashboard sem necessidade de reinicializar a aplicação.
5. **Prevenção de Loops de Mensagens**: O manipulador rastreia a última resposta enviada no campo `estado.ultima_resposta`. Se detectar que responderá a mesma coisa repetidamente frente a mensagens do usuário, ele desvia o fluxo e força a execução da IA com um prompt de anti-loop para humanizar o atendimento.

---

## 2. Fluxograma Textual do Cliente Novo

Quando um número de telefone interage com o bot e não possui registro na tabela `customers` do banco de dados, o bot conduz o seguinte fluxo:

```
[Início do Atendimento]
   │
   ▼
Etapa: 'inicio' ➔ Envia Boas-Vindas e pergunta o Nome
   │
   ▼
Etapa: 'coletar_nome' ➔ Valida o input do usuário
   ├─► [Inválido (Nomes na Blacklist/Muito Curto)] ➔ Repete pedido de nome
   └─► [Válido] ➔ Salva Primeiro Nome na Sessão ➔ Define Etapa: 'menu'
   │
   ▼
Apresenta o Menu Principal (Opções 1 a 7)
   │
   ▼
Usuário digita "1" ou gatilho de agendamento (Intenção 'agendar_horario')
   │
   ▼
Inicia o Fluxo de Agendamento (fluxo_atual: 'agendamento')
   ├─► Escolha de Serviço (Corte, Barba, Combo...)
   ├─► Escolha de Barbeiro (Ou opção "Tanto faz")
   ├─► Escolha de Data (Opções dinâmicas de agenda)
   ├─► Escolha de Horário (Grade de slots livres)
   └─► Confirmação (1-Confirmar, 2-Cancelar)
   │
   ▼
Usuário Confirma (Sim / Opção 1)
   │
   ▼
Bot consulta banco: db.getCustomer(msg.from) ➔ Retorna NULL (Não cadastrado)
   │
   ▼
[Registro Tardio / Pós-Agendamento] (fluxo_atual: 'registro_pos_agendamento')
   │
   ├─► Passo 1: Confirmar Nome (Seu nome é {nome}? 1-Sim, 2-Mudar)
   ├─► Passo 2: Confirmar Telefone (Sugere número de origem ou pede outro)
   └─► Passo 3: Criar PIN de Acesso (Senha com mínimo de 4 dígitos)
   │
   ▼
Executa db.saveCustomer() e bookingService.createBooking()
   │
   ▼
Confirmação do Agendamento + Cadastro Realizado!
   │
   ▼
Pergunta: "Quer marcar mais alguém? (1-Sim, 2-Não)" (Etapa: 'ask_more_booking')
   ├─► [Sim] ➔ Etapa: 'child_name_input' ➔ Coleta nome ➔ Novo fluxo de agendamento
   └─► [Não] ➔ Etapa: 'menu' ➔ Retorna ao Menu Principal
```

---

## 3. Fluxograma Textual do Cliente Já Cadastrado

Se o usuário interage e seu número já possui cadastro ativo na tabela `customers`, o bot adota um caminho acelerado de atendimento:

```
[Início do Atendimento]
   │
   ▼
carregarEstado() identifica cadastro no DB ➔ Etapa: 'quick_confirm_service'
   │
   ▼
Apresenta Menu Rápido: "Oi, {nome}! Vai ser corte hoje? 1-Sim, 2-Outro, 3-Menu"
   │
   ├─► Opção 2 (Outro Serviço) ➔ Exibe Serviços e Preços (Etapa: 'detalhes_servicos')
   ├─► Opção 3 (Ver Menu) ➔ Vai para Menu Principal (Etapa: 'menu')
   └─► Opção 1 (Sim, vai ser Corte)
         │
         ▼
Busca último atendimento concluído (db.getLastCompletedAppointmentByPhone)
         │
         ├─► [Não Encontrado ou Barbeiro Inativo] ➔ Inicia fluxo_atual: 'agendamento'
         └─► [Encontrado Barbeiro e Serviço anteriores]
               │
               ▼
Pergunta preferência: "Prefere o mesmo profissional? 1-Sim, 2-Tanto faz, 3-Outro"
               │
               ├─► Opção 3 (Outro) ➔ Inicia fluxo regular de agendamento
               ├─► Opção 1 (Mesmo Barbeiro) ➔ Pre-preenche serviço e barbeiro
               │   ➔ Salta direto para Escolha de Data
               └─► Opção 2 (Tanto faz) ➔ Pre-preenche serviço, define barbeiro como null
                   ➔ Salta direto para Escolha de Data
```

---

## 4. Estado da Conversa (Máquina de Estados)

A conversa é guiada pela combinação das propriedades `etapa` (Conversação Geral/Telas) e `fluxo_atual` (Processos Multi-Etapa com validação). 

### Tabela de Estados da Conversa

| Estado (`etapa`) | Fluxo (`fluxo_atual`) | Descrição | Próximo Estado Possível |
| :--- | :--- | :--- | :--- |
| `inicio` | `null` | Primeiro contato do usuário. Bot pergunta o nome. | `coletar_nome` |
| `coletar_nome` | `null` | Aguarda o nome do cliente. Valida contra blacklist e formatos. | `menu` |
| `menu` | `null` / `agendamento` | Menu principal ativo. Aguarda opção ou processa etapas de agendamento. | `quick_confirm_service`, `aguardando_vendas_submenu`, `autenticacao_area_cliente`, `consulta_disponibilidade_barbeiro`, `aguardando_confirmacao_recado`, `autenticacao_area_profissional` |
| `quick_confirm_service` | `null` | Menu rápido para clientes cadastrados (Sim/Outro/Menu). | `quick_professional_preference`, `detalhes_servicos`, `menu` |
| `quick_professional_preference` | `null` | Pergunta se prefere o mesmo profissional do último agendamento. | `menu` (vai para data de agendamento ou reinicia regular) |
| `ask_more_booking` | `null` | Pós-agendamento. Pergunta se quer agendar para mais alguém. | `child_name_input`, `menu` |
| `child_name_input` | `null` | Aguarda o nome e parentesco da pessoa adicional. | `booking_for_someone_else` (inicia fluxo de agendamento) |
| `detalhes_servicos` | `null` | Submenu de exibição de detalhes dos serviços. | `menu` |
| `consulta_disponibilidade_barbeiro` | `null` | Pergunta para qual barbeiro deseja buscar agenda. | `menu` (mostra lista de horários livres rápidos) |
| `aguardando_confirmacao_recado` | `null` | Pergunta se deseja deixar recado (equipe offline). | `aguardando_recado`, `menu` |
| `aguardando_recado` | `null` | **Recado Guard:** Captura texto livre do recado. Comandos globais são ignorados aqui. | `menu` (salva no DB e envia notificação) |
| `aguardando_vendas_submenu` | `null` | Submenu de Vendas (1-Serviços, 2-Produtos, 3-Promoções, 0-Voltar). | `aguardando_retorno_vendas`, `aguardando_escolha_produto`, `menu` |
| `aguardando_escolha_produto` | `null` | Exibe os produtos do catálogo e aguarda seleção. | `aguardando_retorno_produto`, `aguardando_vendas_submenu` |
| `autenticacao_area_profissional` | `null` | Aguarda senha profissional para acesso à agenda. | `aguardando_area_profissional_submenu`, `menu` |
| `aguardando_area_profissional_submenu`| `null` | Menu de controle profissional (Agenda de hoje/semana, faturamento). | `aguardando_area_profissional_retorno`, `menu` |
| `autenticacao_area_cliente` | `null` | Aguarda senha/PIN do cliente para liberar área restrita. | `aguardando_area_cliente_submenu`, `menu` |
| `aguardando_area_cliente_submenu` | `null` | Menu principal da área do cliente (Dados, Agendamentos, LGPD). | `area_cliente_dados`, `area_cliente_agendamentos`, `area_cliente_lgpd`, `menu` |
| `visualizando_agendamento` | `null` | Exibe detalhes de um agendamento e permite cancelamento (9). | `area_cliente_agendamentos` |
| `orcamento` / `especialista` / `ativacao` / `contratacao` | `orcamento` / etc. | Fluxos de captação de leads customizados carregados do banco. | `menu` (vai para pós-fluxo correspondente e depois limpa) |

---

## 5. Comandos Especiais e Atalhos Globais

O bot monitora a entrada de mensagens para interceptar comandos e atalhos de navegação.

### Tabela de Comandos Especiais

| Comando / Gatilho | Escopo / Etapa | Ação Executada | Exceção (Quando é ignorado) |
| :--- | :--- | :--- | :--- |
| `/pro` ou `pro` | Qualquer momento | Inicia o fluxo de autenticação e acesso à Área do Profissional. | `inicio`, `coletar_nome`, `aguardando_recado` |
| `menu`, `voltar`, `principal`, `início`, `inicio` | Qualquer momento | Reseta o estado conversacional atual e envia o Menu Principal (preserva telefone/email da sessão). | `inicio`, `coletar_nome`, `aguardando_recado` (Recado Guard) |
| `cancelar`, `sair`, `parar`, `encerrar`, `fim`, `finalizar` | Qualquer momento | Aborta o fluxo ativo (ex: agendamento), limpa o contexto e exibe mensagem de cancelamento. | `inicio`, `coletar_nome`, `aguardando_recado` |
| `9` | `visualizando_agendamento` | Cancela o agendamento em foco (verifica regras de prazo e bloqueio de agenda). | Nenhuma |
| `0` | Submenus / Área do Cliente / Profissional | Retorna para a tela/menu imediatamente anterior. | Nenhuma |

---

## 6. Entrada da IA e Fallback Inteligente

A Inteligência Artificial atua como um assistente de linguagem natural integrado de forma híbrida em duas frentes: **Intercepção Proativa** e **Fallback Conversacional**.

### Onde a IA é acionada?
1. **Intercepção de Palavras Sensíveis (IA Guard)**: Se a mensagem contiver termos de suporte humano (`atendente`, `atendimento`, `reclamação`) ou termos de dúvidas (`preço`, `custa`, `parcelamento`, `endereço`), o bot intercepta a mensagem imediatamente e envia para a IA com instruções customizadas (`instrucaoExtra`).
2. **Falhas Repetidas de Validação**: Se o usuário errar duas vezes o formato de telefone ou e-mail durante fluxos de formulário, a IA é acionada para explicar o erro de forma suave e trazê-lo de volta ao assunto.
3. **Ponte de Empatia (Fluxo Orçamento)**: Após o cliente descrever sua dor/problema no passo 1 do fluxo de orçamento, a IA gera uma resposta empática em linguagem natural e emenda a pergunta do passo 2 sem quebras robóticas.
4. **Modo Fallback Final**: Se a mensagem não bater em nenhuma regra fixa, menu ou intenção local, ela cai no bloco de IA final (`_tryAI(..., force: true)`). Se a IA estiver ativa, responde à dúvida. Se falhar ou estiver desativada, cai no `handleFallback` tradicional (níveis 1 e 2).

### Tratamento de Preços, Serviços e Dúvidas Fora do Menu (Ex: *"vocês fazem luzes?"*)
- **Fluxo do Atendimento**: Perguntas abertas como *"vocês fazem luzes?"* não têm gatilho mapeado nas intenções fixas. Portanto, passam pelas verificações de menu e caem na **IA**.
- **Prevenção de Hallucinações**: A IA opera sob regras estritas configuradas tanto no `SYSTEM_PROMPT_IMMUTABLE` da `AIService.js` quanto nas `vars.REGRAS` geradas a partir do prompt configurado no Dashboard:
  - *"É ESTRITAMENTE PROIBIDO inventar preços ou prazos."*
  - *"Nunca invente informações que não estejam nas instruções de negócio. Se não souber algo, diga que pode encaminhar para a equipe."*
- **Onde está a resposta de fallback?**
  A resposta *"Esse eu preciso confirmar certinho com a equipe, parceiro ✂️"* **não está escrita no código-fonte do bot**. Trata-se de uma geração dinâmica da própria IA. O modelo de linguagem (ex: GPT-4o-Mini), ao receber a regra de que não pode inventar serviços que não estejam na lista de placeholders, e ao mesmo tempo ser instruído a usar gírias masculinas como `"parceiro"` e emojis como `"✂️"`, gera autonomamente essa resposta de negação/encaminhamento humano.
- **Por que pode ter saído "precisoconfirmar" sem espaço?**
  1. **Bug do modelo de IA (Tokenização/Output)**: Modelos menores ou experimentais (como o `arcee-ai/trinity-large-preview:free` listado no seed do banco) podem sofrer instabilidade de concatenação de palavras sob restrições de limite de caracteres (ex: regra de no máximo 150-200 caracteres).
  2. **Placeholder/Template Rendering**: O método `_render` processa templates usando a regex `/{?{([\w.]+)}?}/g`. Se um administrador cadastrou um template de resposta no banco contendo chaves sem espaço (ex: `{preciso}{confirmar}` ou com caracteres não suportados por `[\w.]+` no nome da chave), a substituição pode falhar ou juntar os termos incorretamente.

---

## 7. Pontos de Risco e Ambiguidades

1. **Sessão do Profissional sem Timeout**: Uma vez que o profissional digita `/pro` e autentica seu PIN, o estado da sessão conversacional muda para `aguardando_area_profissional_submenu`. O estado do profissional é persistido indefinidamente até que ele digite `0` (Sair). Se o profissional esquecer de deslogar, qualquer mensagem subsequente (mesmo que seja ele mesmo tentando fazer um agendamento como cliente) ficará presa no menu profissional.
2. **Mensagens Hardcoded em Português**: Embora o bot utilize `_getMsg()` para ler mensagens personalizáveis do banco de dados, diversos fluxos essenciais possuem textos inteiramente em português rígido (hardcoded) no arquivo [messageHandler.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/src/handlers/messageHandler.js):
   - Confirmações de dados pós-agendamento (linhas 1087, 1107, 1109).
   - Menus da área profissional e formatações de faturamento (linhas 665, 672, 2419, etc.).
   - Textos de agendamento de dependentes (linhas 2159, 2163).
3. **Risco de Hallucinação de Preços**: Embora haja restrições no System Prompt imutável, o Business Prompt inserido via banco de dados (Dashboard) pode ser alterado pelo usuário e sobrescrever ou confundir as instruções de proibição de valores do System Prompt, fazendo com que a IA invente preços para serviços não cobertos.
4. **Regex de Filtro de Nomes no Onboarding**: O bot filtra palavras comuns (como 'oi', 'quero', 'bot') na etapa `coletar_nome` utilizando a lista `_nomesInvalidos`. Contudo, se um usuário tiver um nome real coincidente ou usar uma frase mais longa contendo as palavras banidas, o fluxo de coleta pode falhar repetidamente, gerando atrito no primeiro contato.
5. **Concatenação na Confirmação de Agenda**: No fechamento de agendamento de dependentes (`child_name_input`), o bot extrai dados de parentesco e cria um objeto de contexto. Se o nome contiver caracteres especiais, a normalização pode quebrar o fluxo.

---

## 8. Arquivos Analisados

* **Entrada e controle de notificações:** [bot/index.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/index.js)
* **Lógica conversacional principal:** [bot/src/handlers/messageHandler.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/src/handlers/messageHandler.js)
* **Integração com LLM:** [bot/src/services/AIService.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/src/services/AIService.js)
* **Persistência de Sessões e Cadastros:** [bot/src/services/DatabaseService.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/src/services/DatabaseService.js)
* **Regras de Negócio de Agendamento:** [bot/src/services/BookingService.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/bot/src/services/BookingService.js)
* **Notificação a Profissionais (Backend API):** [api/src/services/ProfessionalAppointmentNotificationService.js](file:///home/shadows/Dev-Project/_Bots_/vkbot/api/src/services/ProfessionalAppointmentNotificationService.js)
* **Estrutura de Tabelas e Configuração Inicial:** [infra/init.sql](file:///home/shadows/Dev-Project/_Bots_/vkbot/infra/init.sql)

---

## 9. Perguntas em Aberto

Durante a análise da lógica atual, restaram os seguintes pontos de interrogação sobre o comportamento desejado:
1. **Duração Máxima da Sessão do Profissional**: Qual seria um tempo de inatividade razoável para expirar e deslogar automaticamente uma sessão profissional em `/pro` (ex: 2 horas, 4 horas, fim do dia)?
2. **Tratamento de Clientes Bloqueados**: Quando um cliente tenta agendar e é bloqueado por faltas (late cancellations), o bot informa o bloqueio. Desejamos automatizar um fluxo de solicitação de desbloqueio que crie um lead específico de suporte ou apenas mantemos a mensagem orientando a chamar no atendimento humano?
3. **Escopo dos Dependentes**: O fluxo `booking_for_someone_else` hoje armazena apenas o nome do dependente e o parentesco nas notas do agendamento. Há necessidade de criar um registro formal de dependentes vinculado ao cadastro do cliente titular no banco de dados para reutilização futura?
4. **Política de Segurança para PIN de Clientes**: O PIN da Área do Cliente aceita qualquer valor numérico ou de texto acima de 4 caracteres. Desejamos reforçar para que seja obrigatoriamente numérico de 4 dígitos (estilo cartão) ou manter a flexibilidade atual?

