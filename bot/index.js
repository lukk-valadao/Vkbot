const qrcodeTerminal = require("qrcode-terminal");
const qrcodeImage = require("qrcode");
const { Client, LocalAuth } = require("whatsapp-web.js");
const ConfigLoader = require('./src/core/loader');
const { createClientLifecycle } = require('./src/core/clientLifecycle');
const MessageHandler = require('./src/handlers/messageHandler');
const db = require('./src/services/DatabaseService');
const { verifyLicense } = require('./src/security/license');
const fs = require("fs-extra");
const path = require("path");
const http = require("http");

// IRON SHELL: Verifica a validade e amarração do Hardware ANTES de seguir
// verifyLicense();

// === CARREGAR CONFIGURAÇÕES ===
const loader = new ConfigLoader();
let CONFIGS = {};

const carregarConfigs = async () => {
  console.log('🔄 Carregando configurações...');
  CONFIGS = await loader.loadAll();
  console.log('✅ Configurações carregadas!');
  return CONFIGS;
};

// === INICIALIZAR BOT ===
const client = new Client({
  authStrategy: new LocalAuth({ dataPath: ".wwebjs_auth" }),
  puppeteer: {
    headless: true,
    protocolTimeout: 180000,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--no-zygote",
      "--disable-background-networking",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding"
    ]
  },
});

// === HANDLER DE MENSAGENS ===
let messageHandler;
let botReady = false;
const internalPort = Number(process.env.BOT_INTERNAL_PORT || 3010);
const sessionPath = path.join(__dirname, ".wwebjs_auth", "session");
const runtimeLockFiles = new Set([
  "SingletonLock",
  "SingletonSocket",
  "SingletonCookie",
  "DevToolsActivePort",
]);

async function cleanupChromiumRuntimeFiles() {
  if (!fs.existsSync(sessionPath)) {
    return [];
  }

  const removedFiles = [];
  const files = await fs.readdir(sessionPath);
  for (const file of files) {
    if (!runtimeLockFiles.has(file)) {
      continue;
    }

    try {
      await fs.remove(path.join(sessionPath, file));
      removedFiles.push(file);
    } catch (error) {
      console.warn("[WA LIFECYCLE] cleanup_lock_remove_failed", {
        file,
        error: error.message,
      });
    }
  }

  return removedFiles;
}

const lifecycle = createClientLifecycle({
  initialize: () => client.initialize(),
  destroy: () => client.destroy(),
  cleanupLocks: async () => {
    const removedFiles = await cleanupChromiumRuntimeFiles();
    for (const file of removedFiles) {
      console.log(`   [CLEANUP] Removido: ${file}`);
    }
  },
  logger: {
    log: (message, details = {}) => console.log(message, details),
    warn: (message, details = {}) => console.warn(message, details),
  },
});

function normalizePhoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeWhatsAppDigits(value) {
  const digits = normalizePhoneDigits(value);
  if (!digits) return '';
  if (digits.startsWith('55')) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

async function sendProfessionalNotification(payload = {}) {
  const digits = normalizeWhatsAppDigits(payload.recipient);
  if (!digits) {
    throw new Error('invalid_recipient');
  }

  if (!payload.message || typeof payload.message !== 'string') {
    throw new Error('invalid_message');
  }

  if (!botReady) {
    throw new Error('bot_not_ready');
  }

  console.log('[BOT NOTIFY] Resolving WhatsApp recipient:', {
    appointment_id: payload.appointment_id,
    professional_id: payload.professional_id,
    recipient: payload.recipient,
    digits,
  });

  const numberId = await client.getNumberId(digits);
  if (!numberId?._serialized) {
    const error = new Error('whatsapp_number_not_found');
    error.statusCode = 400;
    error.responseBody = {
      ok: false,
      error: 'whatsapp_number_not_found',
      message: 'Número não encontrado no WhatsApp',
      recipient: digits,
    };
    throw error;
  }

  const chatId = numberId._serialized;
  console.log('[BOT NOTIFY] Sending professional notification:', {
    appointment_id: payload.appointment_id,
    professional_id: payload.professional_id,
    recipient: payload.recipient,
    digits,
    chatId,
  });

  await client.sendMessage(chatId, payload.message);
  return { recipient: chatId, digits, delivered: true };
}

const internalServer = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/internal/professional-notifications') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== process.env.ADMIN_API_KEY) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }

  let rawBody = '';
  req.on('data', (chunk) => {
    rawBody += chunk;
    if (rawBody.length > 1024 * 1024) {
      req.destroy();
    }
  });

  req.on('end', async () => {
    let payload = {};
    try {
      payload = rawBody ? JSON.parse(rawBody) : {};
      const result = await sendProfessionalNotification(payload);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, success: true, ...result }));
    } catch (error) {
      const digits = normalizeWhatsAppDigits(payload?.recipient);
      console.error('[BOT NOTIFY] Failed to send professional notification:', {
        appointment_id: payload?.appointment_id,
        professional_id: payload?.professional_id,
        recipient: payload?.recipient,
        digits,
        error: error.message,
        stack: error.stack,
      });

      const statusCode = error.statusCode || 500;
      const responseBody = error.responseBody || { ok: false, error: error.message };
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(responseBody));
    }
  });
});

client.on("message", async (msg) => {
  if (!messageHandler) return;
  await messageHandler.process(msg, client, CONFIGS);
});

// === EVENTOS ===
client.on("qr", async (qr) => {
  botReady = false;
  console.log("📲 Escaneie o QR Code:");
  qrcodeTerminal.generate(qr, { small: true });
  
  // Gera imagem Base64 e salva no banco
  try {
    const qrImageBase64 = await qrcodeImage.toDataURL(qr, {
      width: 1200,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
    await db.updateBotStatus('waiting_qr', qrImageBase64);
  } catch (err) {
    console.error('Erro ao gerar imagem QR:', err);
  }
});

client.on("authenticated", async () => {
  lifecycle.markConnectionHealthy("authenticated");
});

client.on("ready", async () => {
  botReady = true;
  lifecycle.markConnectionHealthy("ready");
  console.log(`✅ ${CONFIGS.company?.empresa?.nome || 'Bot'} - Online!`);
  await db.updateBotStatus('online');
});

client.on("auth_failure", async (message) => {
  botReady = false;
  console.warn("[WA LIFECYCLE] auth_failure", { message });
  await db.updateBotStatus('offline');
  await lifecycle.cleanupClientRuntime("auth_failure");
  lifecycle.scheduleRetry("auth_failure");
});

client.on("disconnected", async (reason) => {
    botReady = false;
    console.warn("[WA LIFECYCLE] disconnected", { reason });
    await db.updateBotStatus('offline');
    await lifecycle.cleanupClientRuntime(`disconnected:${reason || "unknown"}`);
    lifecycle.scheduleRetry(`disconnected:${reason || "unknown"}`);
});

// === INICIALIZAÇÃO ===
(async () => {
  console.log('🚀 Iniciando bot...');
  await carregarConfigs();
  console.log('📦 Inicializando MessageHandler...');
  messageHandler = new MessageHandler(loader, CONFIGS);
  internalServer.listen(internalPort, () => {
    console.log(`📨 Canal interno de notificações ativo na porta ${internalPort}`);
  });

  // === LIMPEZA DE LOCKS DO CHROMIUM ===
  console.log('🧹 Limpando travas de sessões anteriores...');
  const removedFiles = await cleanupChromiumRuntimeFiles();
  if (removedFiles.length === 0) {
    console.log('   [CLEANUP] Nenhuma trava encontrada.');
  } else {
    removedFiles.forEach((file) => {
      console.log(`   [CLEANUP] Removido: ${file}`);
    });
  }

  console.log('🔌 Conectando ao WhatsApp (isso pode demorar)...');
  lifecycle.initializeClient('startup').catch(() => {
    // O ciclo de retry/cleanup fica centralizado no lifecycle.
  });
  console.log('⌛ Aguardando eventos do WhatsApp...');
})();
