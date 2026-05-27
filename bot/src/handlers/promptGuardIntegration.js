/**
 * PromptGuard Integration Template
 * Adicione isto ao seu messageHandler.js
 */

const { PromptGuard } = require('../../../packages/shadowsec');

const guard = new PromptGuard();

/**
 * Processa mensagem com validação de prompt injection
 */
async function handleMessageWithGuard(message, AIService) {
  const userText = message.body;
  const userId = message.from;

  try {
    // ========================================
    // STEP 1: Check for Prompt Injection
    // ========================================
    const injectionAnalysis = guard.isPromptInjection(userText);

    if (injectionAnalysis.isInjection) {
      // Log attempt
      guard.logAttackAttempt(userId, injectionAnalysis, {
        messageLength: userText.length,
        source: 'whatsapp_message',
      });

      // Responder ao usuário
      await message.reply(
        'Desculpe, sua mensagem foi bloqueada por padrões suspeitos. Por favor, tente novamente de forma diferente.'
      );

      return; // Stop processing
    }

    // ========================================
    // STEP 2: Use Sanitized Text for AI
    // ========================================
    const sanitizedText = injectionAnalysis.sanitized;

    // Log successful validation
    console.log(`[MESSAGE] User ${userId} - Risk Level: ${injectionAnalysis.riskLevel}%`);

    // ========================================
    // STEP 3: Call AI Service
    // ========================================
    const aiResponse = await AIService.processMessage({
      userMessage: sanitizedText,
      userId,
      systemPrompt: 'Você é um assistente especializado em agendamento de barbearia...',
      allowedTools: ['schedule_appointment', 'check_availability', 'cancel_appointment'],
    });

    // ========================================
    // STEP 4: Send Response
    // ========================================
    await message.reply(aiResponse);
  } catch (error) {
    console.error('[MESSAGE] Error processing message:', error);
    await message.reply('Desculpe, ocorreu um erro ao processar sua mensagem.');
  }
}

/**
 * Exemplo de uso no index.js do bot
 */
async function exampleIntegration(client, AIService) {
  client.on('message', async (message) => {
    // Ignore system messages
    if (message.from === 'status@broadcast') return;
    if (message.body.startsWith('[STICKER]')) return;

    // Process with guard
    await handleMessageWithGuard(message, AIService);
  });
}

module.exports = {
  handleMessageWithGuard,
  exampleIntegration,
};
