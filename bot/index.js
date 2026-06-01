const qrcodeTerminal = require("qrcode-terminal");
const qrcodeImage = require("qrcode");
const { Client, LocalAuth } = require("whatsapp-web.js");
const ConfigLoader = require('./src/core/loader');
const MessageHandler = require('./src/handlers/messageHandler');
const db = require('./src/services/DatabaseService');
const { verifyLicense } = require('./src/security/license');
const fs = require("fs-extra");
const path = require("path");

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

client.on("message", async (msg) => {
  if (!messageHandler) return;
  await messageHandler.process(msg, client, CONFIGS);
});

// === EVENTOS ===
client.on("qr", async (qr) => {
  console.log("📲 Escaneie o QR Code:");
  qrcodeTerminal.generate(qr, { small: true });
  
  // Gera imagem Base64 e salva no banco
  try {
    const qrImageBase64 = await qrcodeImage.toDataURL(qr, {
      width: 800,
      margin: 2,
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

client.on("ready", async () => {
  console.log(`✅ ${CONFIGS.company?.empresa?.nome || 'Bot'} - Online!`);
  await db.updateBotStatus('online');
});

client.on("disconnected", async () => {
    console.log("❌ Bot desconectado!");
    await db.updateBotStatus('offline');
    setTimeout(() => {
      console.log("🔁 Tentando reconectar bot após desconexão...");
      client.initialize().catch(err => {
        console.error('❌ Falha na tentativa de reconexão:', err);
      });
    }, 5000);
});

// === INICIALIZAÇÃO ===
(async () => {
  console.log('🚀 Iniciando bot...');
  await carregarConfigs();
  console.log('📦 Inicializando MessageHandler...');
  messageHandler = new MessageHandler(loader, CONFIGS);

  // === LIMPEZA DE LOCKS DO CHROMIUM ===
  console.log('🧹 Limpando travas de sessões anteriores...');
  const sessionPath = path.join(__dirname, ".wwebjs_auth", "session");
  if (fs.existsSync(sessionPath)) {
    const files = fs.readdirSync(sessionPath);
    files.forEach(file => {
      if (file.includes("Singleton")) {
        try {
          fs.removeSync(path.join(sessionPath, file));
          console.log(`   [CLEANUP] Removido: ${file}`);
        } catch (err) {
          console.warn(`   [CLEANUP] Falha ao remover ${file}:`, err.message);
        }
      }
    });
  }

  console.log('🔌 Conectando ao WhatsApp (isso pode demorar)...');
  client.initialize().catch(err => {
    console.error('❌ Erro na inicialização do cliente:', err);
    setTimeout(() => {
      console.log("🔁 Tentando inicializar novamente após erro...");
      client.initialize().catch(retryErr => {
        console.error('❌ Erro na reinicialização do cliente:', retryErr);
      });
    }, 8000);
  });
  console.log('⌛ Aguardando eventos do WhatsApp...');
})();
