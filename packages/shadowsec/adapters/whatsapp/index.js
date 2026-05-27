const { PromptGuard } = require('../../runtime/promptguard/promptGuard');

function createWhatsAppPromptGuard(options = {}) {
  const guard = options.guard || new PromptGuard(options.promptguard);
  const blockedMessage = options.blockedMessage ||
    'Desculpe, sua mensagem foi bloqueada por padrões suspeitos. Por favor, tente novamente de forma diferente.';

  async function handleMessageWithGuard(message, next) {
    const userText = message.body;
    const userId = message.from;
    const analysis = guard.isPromptInjection(userText);

    if (analysis.isInjection) {
      guard.logAttackAttempt(userId, analysis, {
        messageLength: String(userText || '').length,
        source: 'whatsapp_message',
      });
      await message.reply(blockedMessage);
      return { blocked: true, analysis };
    }

    await next({
      message,
      sanitizedText: analysis.sanitized,
      analysis,
    });

    return { blocked: false, analysis };
  }

  return {
    guard,
    handleMessageWithGuard,
  };
}

module.exports = {
  createWhatsAppPromptGuard,
};
