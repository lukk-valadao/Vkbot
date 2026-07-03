const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'pg') {
    return {
      Pool: class FakePool {
        async query() {
          throw new Error('Pool.query should not be called in customer area tests');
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
    menu: {
      principal: [
        { id: 1, titulo: 'Agendar', acao: 'iniciar_agendamento' },
        { id: 7, titulo: 'Área do Cliente', acao: 'area_cliente', node: 'area_cliente' },
      ],
    },
    messages: { greetings: { boas_vindas: 'Olá!' } },
  };
  const handler = new MessageHandler(loader, configs);
  handler._delay = async () => {};
  handler._responderConversacional = () => null;
  handler._tryAI = async () => null;
  handler._notifyDashboard = async () => {};
  handler.atualizarMetrica = async () => {};
  return handler;
}

test('option 7 opens simple customer area without secure area or password prompts', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '7' }, {});

  assert.equal(estado.etapa, 'aguardando_area_cliente_simples_submenu');
  assert.match(sent[0], /Área do Cliente 👤/);
  assert.match(sent[0], /Meus agendamentos ativos/);
  assert.match(sent[0], /Privacidade/);
  assert.doesNotMatch(sent[0], /Área Segura/i);
  assert.doesNotMatch(sent[0], /senha de acesso/i);
  assert.doesNotMatch(sent[0], /PIN/i);
});

test('intent area_cliente opens the same simple customer area flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];

  handler.carregarEstado = async () => estado;
  handler.encontrarIntencao = () => ({ acao: 'area_cliente' });
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: 'quero ver minha área do cliente' }, {});

  assert.equal(estado.etapa, 'aguardando_area_cliente_simples_submenu');
  assert.match(sent[0], /Área do Cliente 👤/);
  assert.match(sent[0], /vinculados a este WhatsApp/i);
});

test('customer area appointments use current whatsapp and hide inactive statuses', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  const originalGetAppointments = db.getUserActiveAppointments;
  let requestedPhoneId = null;

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getUserActiveAppointments = async (phoneId) => {
    requestedPhoneId = phoneId;
    return [
      {
        service_name: 'Corte Profissional',
        professional_name: 'Davi',
        appointment_date: '2026-07-02',
        appointment_time: '14:30:00',
        status: 'confirmed',
      },
      {
        service_name: 'Barba Express',
        professional_name: 'Tsoi',
        appointment_date: '2026-07-03',
        appointment_time: '10:00:00',
        status: 'calling',
      },
      {
        service_name: 'Servico Concluido',
        professional_name: 'Outro',
        appointment_date: '2026-07-01',
        appointment_time: '09:00:00',
        status: 'completed',
      },
      {
        service_name: 'Servico Cancelado',
        professional_name: 'Outro',
        appointment_date: '2026-07-04',
        appointment_time: '11:00:00',
        status: 'cancelled',
      },
      {
        service_name: 'Servico Expirado',
        professional_name: 'Outro',
        appointment_date: '2026-07-05',
        appointment_time: '12:00:00',
        status: 'expired',
      },
    ];
  };

  try {
    await handler._processInternal({ from: '5511999990000@c.us', body: '7' }, {});
    sent.length = 0;
    await handler._processInternal({ from: '5511999990000@c.us', body: '1' }, {});
  } finally {
    db.getUserActiveAppointments = originalGetAppointments;
  }

  assert.equal(requestedPhoneId, '5511999990000@c.us');
  assert.equal(estado.etapa, 'area_cliente_simples_agendamentos');
  assert.match(sent[0], /Seus agendamentos ativos:/);
  assert.match(sent[0], /Corte Profissional/);
  assert.match(sent[0], /Profissional: Davi/);
  assert.match(sent[0], /Hora: 14:30/);
  assert.match(sent[0], /Status: confirmado/);
  assert.match(sent[0], /Barba Express/);
  assert.match(sent[0], /Status: chamando/);
  assert.doesNotMatch(sent[0], /Servico Concluido/);
  assert.doesNotMatch(sent[0], /Servico Cancelado/);
  assert.doesNotMatch(sent[0], /Servico Expirado/);
  assert.doesNotMatch(sent[0], /completed|cancelled|expired|no_show/i);
});

test('customer area appointments show empty state when whatsapp has no active appointments', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'aguardando_area_cliente_simples_submenu', fluxo_atual: null, contexto: {} };
  const sent = [];
  const originalGetAppointments = db.getUserActiveAppointments;

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getUserActiveAppointments = async () => [];

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getUserActiveAppointments = originalGetAppointments;
  }

  assert.equal(estado.etapa, 'area_cliente_simples_agendamentos');
  assert.match(sent[0], /não possui agendamentos ativos vinculados a este WhatsApp/i);
  assert.match(sent[0], /0 - Voltar/);
});

test('customer area option 2 shows privacy text', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'aguardando_area_cliente_simples_submenu', fluxo_atual: null, contexto: {} };
  const sent = [];

  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '2' }, {});

  assert.equal(estado.etapa, 'area_cliente_simples_privacidade');
  assert.match(sent[0], /^Privacidade:/);
  assert.match(sent[0], /Não pedimos senha por aqui\./);
  assert.match(sent[0], /0 - Voltar/);
});

test('customer area option 0 returns to main menu', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'aguardando_area_cliente_simples_submenu', fluxo_atual: null, contexto: {} };
  let menuShown = false;

  handler.carregarEstado = async () => estado;
  handler._send = async () => {};
  handler._enviarMenu = async () => { menuShown = true; };

  await handler._processInternal({ from: 'u1', body: '0' }, {});

  assert.equal(estado.etapa, 'menu');
  assert.equal(menuShown, true);
});

test('/pro remains routed to professional area flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: 'agendamento', contexto: {} };
  let professionalAreaOpened = false;

  handler.carregarEstado = async () => estado;
  handler._openProfessionalArea = async () => {
    professionalAreaOpened = true;
  };

  await handler._processInternal({ from: 'u1', body: '/pro' }, {});

  assert.equal(professionalAreaOpened, true);
});
