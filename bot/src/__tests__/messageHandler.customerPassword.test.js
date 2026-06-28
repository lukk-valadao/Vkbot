const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'pg') {
    return {
      Pool: class FakePool {
        async query() {
          throw new Error('Pool.query should not be called in customer password tests');
        }
      },
    };
  }

  if (request === 'axios') {
    const fakeClient = {
      get: async () => ({ data: {} }),
      post: async () => ({ data: {} }),
    };

    return {
      ...fakeClient,
      create: () => fakeClient,
    };
  }

  if (request === 'whatsapp-web.js') {
    return {
      MessageMedia: class FakeMessageMedia {},
    };
  }

  return originalLoad(request, parent, isMain);
};

const db = require('../services/DatabaseService');
const MessageHandler = require('../handlers/messageHandler');

function buildHandler() {
  const loader = { loadAll: async () => ({}) };
  const configs = {
    company: { empresa: { nome: 'WataBot' } },
    menu: { principal: [{ id: 1, titulo: 'Agendar' }] },
    messages: { greetings: { boas_vindas: 'Olá!' } }
  };
  const handler = new MessageHandler(loader, configs);
  handler._delay = async () => {};
  handler._responderConversacional = () => null;
  handler._tryAI = async () => null;
  handler._notifyDashboard = async () => {};
  handler.atualizarMetrica = async () => {};
  return handler;
}

test('customer password change does not allow empty current password', async () => {
  const handler = buildHandler();
  const originalGetCustomer = db.getCustomer;
  const estado = { nome: 'Oslo', etapa: 'trocando_senha_atual', contexto: {} };
  const sent = [];

  db.getCustomer = async () => ({ password_hash: handler._hashPassword('Atual123') });
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processInternal({ from: 'u1', body: '' }, {});
    assert.match(sent[0], /Senha atual incorreta\./);
    assert.equal(estado.etapa, 'trocando_senha_atual');
  } finally {
    db.getCustomer = originalGetCustomer;
  }
});

test('customer password change rejects incorrect current password', async () => {
  const handler = buildHandler();
  const originalGetCustomer = db.getCustomer;
  const estado = { nome: 'Oslo', etapa: 'trocando_senha_atual', contexto: {} };
  const sent = [];

  db.getCustomer = async () => ({ password_hash: handler._hashPassword('Atual123') });
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processInternal({ from: 'u1', body: 'Errada123' }, {});
    assert.match(sent[0], /Senha atual incorreta\./);
    assert.equal(estado.etapa, 'trocando_senha_atual');
  } finally {
    db.getCustomer = originalGetCustomer;
  }
});

test('customer password change rejects weak new password', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'trocando_senha_nova', contexto: {} };
  const sent = [];

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '12345678' }, {});
  assert.equal(sent[0], 'A nova senha precisa ter pelo menos 8 caracteres, contendo letras e números.');
  assert.equal(estado.etapa, 'trocando_senha_nova');
  assert.equal(estado.contexto.nova_senha_tmp, undefined);
});

test('customer password change rejects mismatched confirmation', async () => {
  const handler = buildHandler();
  const estado = {
    nome: 'Oslo',
    etapa: 'trocando_senha_confirma',
    contexto: { nova_senha_tmp: 'NovaSenha123' },
  };
  const sent = [];
  let updateCalled = false;
  const originalUpdate = db.updateCustomerData;

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.updateCustomerData = async () => { updateCalled = true; };

  try {
    await handler._processInternal({ from: 'u1', body: 'OutraSenha123' }, {});
    assert.equal(sent[0], 'A nova senha e a confirmação não conferem.');
    assert.equal(estado.etapa, 'trocando_senha_nova');
    assert.equal(estado.contexto.nova_senha_tmp, undefined);
    assert.equal(updateCalled, false);
  } finally {
    db.updateCustomerData = originalUpdate;
  }
});

test('customer password change saves hashed password after valid flow', async () => {
  const handler = buildHandler();
  const originalGetCustomer = db.getCustomer;
  const originalUpdate = db.updateCustomerData;
  const estado = { nome: 'Oslo', etapa: 'trocando_senha_atual', contexto: {} };
  const sent = [];
  let savedPayload = null;

  db.getCustomer = async () => ({ password_hash: handler._hashPassword('Atual123') });
  db.updateCustomerData = async (_phone, payload) => { savedPayload = payload; };
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler._handleMeusDados = async () => 'dados';

  try {
    await handler._processInternal({ from: 'u1', body: 'Atual123' }, {});
    assert.equal(estado.etapa, 'trocando_senha_nova');

    await handler._processInternal({ from: 'u1', body: 'NovaSenha123' }, {});
    assert.equal(estado.etapa, 'trocando_senha_confirma');

    await handler._processInternal({ from: 'u1', body: 'NovaSenha123' }, {});
    assert.equal(sent[2], 'Senha alterada com sucesso.');
    assert.equal(estado.etapa, 'area_cliente_dados');
    assert.equal(savedPayload.password_hash, handler._hashPassword('NovaSenha123'));
    assert.notEqual(savedPayload.password_hash, 'NovaSenha123');
  } finally {
    db.getCustomer = originalGetCustomer;
    db.updateCustomerData = originalUpdate;
  }
});
