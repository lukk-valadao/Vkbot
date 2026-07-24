const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../services/DatabaseService');
const MessageHandler = require('../handlers/messageHandler');

function buildHandler() {
  const loader = { loadAll: async () => ({}) };
  const configs = {
    company: { empresa: { nome: 'WataBot' } },
    menu: { principal: [{ id: 1, titulo: 'Agendar' }, { id: 2, titulo: 'Serviços' }] },
    messages: { greetings: { boas_vindas: 'Olá!' } }
  };
  const handler = new MessageHandler(loader, configs);
  handler._delay = async () => {};
  handler._responderConversacional = () => null;
  handler._tryAI = async () => null;
  handler._notifyDashboard = async () => {};
  return handler;
}

function cloneSession(value) {
  return JSON.parse(JSON.stringify(value));
}

test('carregarEstado puts registered customer in quick_confirm_service when no session', async () => {
  const handler = buildHandler();
  const originalGetSession = db.getSession;
  const originalGetCustomer = db.getCustomer;
  db.getSession = async () => null;
  db.getCustomer = async () => ({ name: 'Oslo' });

  try {
    const estado = await handler.carregarEstado('5511999990000@c.us');
    assert.equal(estado.etapa, 'quick_confirm_service');
    assert.equal(estado.nome, 'Oslo');
  } finally {
    db.getSession = originalGetSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('carregarEstado preserves inicio_opcoes without valid name', async () => {
  const handler = buildHandler();
  const sessions = new Map();
  const originalGetSession = db.getSession;
  const originalGetCustomer = db.getCustomer;

  sessions.set('new-user@c.us', {
    phone_id: 'new-user@c.us',
    nome: null,
    etapa: 'inicio_opcoes',
    fluxo_atual: null,
    passo_atual: 0,
    contexto: {},
    aguardando_validacao: null,
    contador_fallback: 0,
    servico_selecionado: null,
    protocolo_atual: null,
  });

  db.getSession = async (phoneId) => {
    const session = sessions.get(phoneId);
    return session ? cloneSession(session) : null;
  };
  db.getCustomer = async () => null;

  try {
    const estado = await handler.carregarEstado('new-user@c.us');
    assert.equal(estado.etapa, 'inicio_opcoes');
    assert.equal(estado.nome, null);
  } finally {
    db.getSession = originalGetSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('carregarEstado preserves ask_more_booking without valid name', async () => {
  const handler = buildHandler();
  const sessions = new Map();
  const originalGetSession = db.getSession;
  const originalGetCustomer = db.getCustomer;

  sessions.set('new-user@c.us', {
    phone_id: 'new-user@c.us',
    nome: 'Cliente WhatsApp',
    etapa: 'ask_more_booking',
    fluxo_atual: null,
    passo_atual: 0,
    contexto: {},
    aguardando_validacao: null,
    contador_fallback: 0,
    servico_selecionado: null,
    protocolo_atual: null,
  });

  db.getSession = async (phoneId) => {
    const session = sessions.get(phoneId);
    return session ? cloneSession(session) : null;
  };
  db.getCustomer = async () => null;

  try {
    const estado = await handler.carregarEstado('new-user@c.us');
    assert.equal(estado.etapa, 'ask_more_booking');
    assert.equal(estado.nome, 'Cliente WhatsApp');
  } finally {
    db.getSession = originalGetSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('_getDisplayName uses friendly fallback for unnamed and legacy placeholder customers', () => {
  const handler = buildHandler();

  assert.equal(handler._getDisplayName(null), 'Parceiro/a');
  assert.equal(handler._getDisplayName('Cliente WhatsApp'), 'Parceiro/a');
  assert.equal(handler._getDisplayName('Parceiro/a'), 'Parceiro/a');
  assert.equal(handler._getDisplayName('Oslo'), 'Oslo');
});

test('_isValidCustomerName rejects visual fallback and legacy placeholders', () => {
  const handler = buildHandler();

  assert.equal(handler._isValidCustomerName('Parceiro/a'), false);
  assert.equal(handler._isValidCustomerName('Cliente WhatsApp'), false);
  assert.equal(handler._isValidCustomerName('5511999990000'), false);
  assert.equal(handler._isValidCustomerName('Ana Maria'), true);
});

test('quick entry sends prompt for registered customer', async () => {
  const handler = buildHandler();
  const sent = [];
  handler.carregarEstado = async () => ({ nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} });
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: 'oi' }, {});
  assert.match(sent[0], /Oi, Oslo! Vai ser corte hoje\?/);
});

test('quick option 1 starts booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  let started = false;
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => { started = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: '1' }, {});
  assert.equal(started, true);
  assert.equal(estado.etapa, 'menu');
});

test('quick option 1 shows booking guidance before quick professional preference', async () => {
  const handler = buildHandler();
  const originalGetLastCompletedAppointmentByPhone = db.getLastCompletedAppointmentByPhone;
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._getQuickEntryDefaultService = () => ({ id: 'svc-1', name: 'Corte', duration_min: 30 });
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getLastCompletedAppointmentByPhone = async () => ({
    last_professional: { id: 'prof-1', name: 'Barba Negra', active: true }
  });

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getLastCompletedAppointmentByPhone = originalGetLastCompletedAppointmentByPhone;
  }

  assert.equal(estado.etapa, 'quick_professional_preference');
  assert.match(sent[0], /Este é um agendamento automático/i);
  assert.match(sent[0], /Seu último atendimento foi com Barba Negra/i);
  assert.match(sent[0], /1 - Sim, Barba Negra/i);
});

test('quick option 2 shows services list', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  let servicesShown = false;
  handler.carregarEstado = async () => estado;
  handler.handleServicos = async () => { servicesShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: '2' }, {});
  assert.equal(servicesShown, true);
  assert.equal(estado.etapa, 'detalhes_servicos');
});

test('quick option 3 shows traditional menu', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  let menuShown = false;
  handler.carregarEstado = async () => estado;
  handler._enviarMenu = async () => { menuShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: '3' }, {});
  assert.equal(menuShown, true);
  assert.equal(estado.etapa, 'menu');
});

test('global menu command works during quick state', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  let menuShown = false;
  handler.carregarEstado = async () => estado;
  handler._enviarMenu = async () => { menuShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: 'menu' }, {});
  assert.equal(menuShown, true);
});

test('global cancelar command clears state during quick state', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', fluxo_atual: 'agendamento', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: 'cancelar' }, {});
  assert.equal(estado.fluxo_atual, null);
  assert.equal(estado.etapa, 'menu');
  assert.match(sent[0], /Cancelado/);
});

test('new customer first contact shows simplified initial prompt', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u2', body: 'oi' }, {});
  assert.equal(estado.etapa, 'inicio_opcoes');
  assert.match(sent[0], /1️⃣ Agendamento/);
  assert.match(sent[0], /2️⃣ Menu/);
  assert.ok(!sent[0].includes('Como posso te chamar'));
});

test('initial prompt option 1 starts booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  const originalGetCustomer = db.getCustomer;
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte' }, { id: 'svc-2', name: 'Barba' }];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getCustomer = async () => null;

  try {
    await handler._processInternal({ from: 'u2', body: '1' }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.match(sent[0], /Este é um agendamento automático/i);
  assert.match(sent[0], /Qual serviço você deseja\?/i);
});

test('duplicate initial booking option is not reused as the first service selection', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;
  const sent = [];

  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [
    { id: 'combo-ii', name: 'Combo II (Corte + Barba + Sobrancelha)' },
    { id: 'corte', name: 'Corte' },
  ];
  handler._getSelectableProfessionals = async () => [];
  handler._sendBookingDateOptions = async () => { sent.push('DATE_OPTIONS'); };
  handler.salvarEstado = async () => {};
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getCustomer = async () => null;

  const message = {
    from: 'new-customer@c.us',
    body: '1',
    id: { _serialized: 'false_5511999999999@c.us_DUPLICATE-1' },
  };

  try {
    await Promise.all([
      handler.process(message, {}),
      handler.process({ ...message, id: { ...message.id } }, {}),
    ]);
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(estado.contexto.booking.serviceId, null);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Qual serviço você deseja\?/i);
});

test('different message IDs keep a deliberate second service selection', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;

  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'combo-ii', name: 'Combo II' }];
  handler._getSelectableProfessionals = async () => [];
  handler._sendBookingDateOptions = async () => ({ sent: true });
  handler.salvarEstado = async () => {};
  handler._send = async () => ({ sent: true });
  db.getCustomer = async () => null;

  try {
    await handler.process({ from: 'new-customer@c.us', body: '1', id: { _serialized: 'event-1' } }, {});
    await handler.process({ from: 'new-customer@c.us', body: '1', id: { _serialized: 'event-2' } }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.contexto.booking.serviceId, 'combo-ii');
});

test('message without ID continues through the normal booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;
  let promptCount = 0;

  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte' }];
  handler.salvarEstado = async () => {};
  handler._send = async () => { promptCount += 1; };
  db.getCustomer = async () => null;

  try {
    await handler.process({ from: 'new-customer@c.us', body: '1' }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(estado.contexto.booking.serviceId, null);
  assert.equal(promptCount, 1);
});

test('same ID is accepted again after the deduplication TTL expires', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;
  const originalDateNow = Date.now;
  let now = 1_000_000;

  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'combo-ii', name: 'Combo II' }];
  handler._getSelectableProfessionals = async () => [];
  handler._sendBookingDateOptions = async () => ({ sent: true });
  handler.salvarEstado = async () => {};
  handler._send = async () => ({ sent: true });
  db.getCustomer = async () => null;
  Date.now = () => now;

  try {
    const message = { from: 'new-customer@c.us', body: '1', id: { _serialized: 'event-ttl' } };
    await handler.process(message, {});
    now += (15 * 60 * 1000) + 1;
    await handler.process(message, {});
  } finally {
    Date.now = originalDateNow;
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.contexto.booking.serviceId, 'combo-ii');
});

test('deduplication cache stays capped at 5000 IDs', () => {
  const handler = buildHandler();
  const originalDateNow = Date.now;
  Date.now = () => 1_000_000;

  try {
    for (let index = 0; index < 5001; index += 1) {
      assert.equal(handler._reserveMessageId(`event-${index}`), true);
    }
  } finally {
    Date.now = originalDateNow;
  }

  assert.equal(handler.processedMessageIds.size, 5000);
  assert.equal(handler.processedMessageIds.has('event-0'), false);
  assert.equal(handler.processedMessageIds.has('event-5000'), true);
});

test('initial prompt option 2 opens full main menu', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  let menuShown = false;
  handler.carregarEstado = async () => estado;
  handler._enviarMenu = async () => { menuShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u2', body: '2' }, {});
  assert.equal(estado.etapa, 'menu');
  assert.equal(menuShown, true);
});

test('initial prompt text menu opens full main menu', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  let menuShown = false;
  handler.carregarEstado = async () => estado;
  handler._enviarMenu = async () => { menuShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u2', body: 'menu' }, {});
  assert.equal(estado.etapa, 'menu');
  assert.equal(menuShown, true);
});

test('initial prompt service text starts booking for that service without looping', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  let selectedService = null;
  handler.carregarEstado = async () => estado;
  handler._getServicesList = () => [
    { id: 'svc-1', name: 'Tapa total' },
      { id: 'svc-2', name: 'Barba' },
      { id: 'svc-3', name: 'Corte' },
    ];
  handler._startBookingFlow = async (_client, _chatId, nextEstado, options = {}) => {
    selectedService = options.preselectedService;
    nextEstado.fluxo_atual = 'agendamento';
    nextEstado.etapa = 'menu';
  };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u2', body: 'corte' }, {});
  assert.equal(estado.etapa, 'menu');
  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(selectedService?.name, 'Corte');
});

test('initial prompt booking intent text starts booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  let started = false;
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => {
    started = true;
    estado.fluxo_atual = 'agendamento';
  };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u2', body: 'quero agendar' }, {});
  assert.equal(started, true);
  assert.equal(estado.fluxo_atual, 'agendamento');
});

test('initial prompt invalid text shows clear options without repeating original greeting', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'inicio_opcoes', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u2', body: 'texto invalido' }, {});
  assert.equal(estado.etapa, 'inicio_opcoes');
  assert.match(sent[0], /1️⃣ Agendamento/);
  assert.match(sent[0], /2️⃣ Menu/);
  assert.match(sent[0], /digitar o nome do serviço/i);
  assert.equal(sent[0].includes('Eu sou o assistente virtual'), false);
});

test('new customer keeps persisted inicio_opcoes between independent messages', async () => {
  const sessions = new Map();
  const originalGetSession = db.getSession;
  const originalSaveSession = db.saveSession;
  const originalGetCustomer = db.getCustomer;

  db.getSession = async (phoneId) => {
    const session = sessions.get(phoneId);
    return session ? cloneSession(session) : null;
  };
  db.saveSession = async (phoneId, estado) => {
    sessions.set(phoneId, {
      phone_id: phoneId,
      nome: estado.nome,
      etapa: estado.etapa,
      fluxo_atual: estado.fluxo_atual,
      passo_atual: estado.passo_atual,
      contexto: cloneSession(estado.contexto || {}),
      aguardando_validacao: estado.aguardando_validacao,
      contador_fallback: estado.contador_fallback,
      servico_selecionado: estado.servico_selecionado,
      protocolo_atual: estado.protocolo_atual,
    });
  };
  db.getCustomer = async () => null;

  try {
    const firstHandler = buildHandler();
    const firstSent = [];
    firstHandler._send = async (_client, _to, text) => { firstSent.push(text); };

    await firstHandler._processInternal({ from: 'persisted-user@c.us', body: 'Boa noite' }, {});
    await firstHandler.salvarEstado('persisted-user@c.us');

    assert.equal(sessions.get('persisted-user@c.us')?.etapa, 'inicio_opcoes');
    assert.match(firstSent[0], /1️⃣ Agendamento/);

    const secondHandler = buildHandler();
    secondHandler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
    secondHandler._getServicesList = () => [{ id: 'svc-1', name: 'Corte' }, { id: 'svc-2', name: 'Barba' }];
    const secondSent = [];
    secondHandler._send = async (_client, _to, text) => { secondSent.push(text); };

    await secondHandler._processInternal({ from: 'persisted-user@c.us', body: '1' }, {});

    assert.equal(secondHandler.getEstado('persisted-user@c.us').etapa, 'menu');
    assert.equal(secondHandler.getEstado('persisted-user@c.us').fluxo_atual, 'agendamento');
    assert.match(secondSent[0], /Qual serviço você deseja\?/i);
    assert.equal(/Quer agendar um corte ou atendimento/i.test(secondSent[0]), false);
  } finally {
    db.getSession = originalGetSession;
    db.saveSession = originalSaveSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('post-booking option 2 finishes without restarting the initial prompt', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'ask_more_booking', fluxo_atual: null, contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u2', body: '2' }, {});

  assert.equal(estado.etapa, 'pos_agendamento_finalizado');
  assert.match(sent[0], /Seu horário está confirmado/i);
  assert.match(sent[0], /digite menu/i);
  assert.equal(/Quer agendar um corte ou atendimento/i.test(sent[0]), false);
});

test('persisted ask_more_booking option 2 finishes without restarting the initial prompt', async () => {
  const sessions = new Map();
  const originalGetSession = db.getSession;
  const originalSaveSession = db.saveSession;
  const originalGetCustomer = db.getCustomer;

  sessions.set('persisted-booking@c.us', {
    phone_id: 'persisted-booking@c.us',
    nome: 'Cliente WhatsApp',
    etapa: 'ask_more_booking',
    fluxo_atual: null,
    passo_atual: 0,
    contexto: {},
    aguardando_validacao: null,
    contador_fallback: 0,
    servico_selecionado: null,
    protocolo_atual: null,
  });

  db.getSession = async (phoneId) => {
    const session = sessions.get(phoneId);
    return session ? cloneSession(session) : null;
  };
  db.saveSession = async (phoneId, estado) => {
    sessions.set(phoneId, {
      phone_id: phoneId,
      nome: estado.nome,
      etapa: estado.etapa,
      fluxo_atual: estado.fluxo_atual,
      passo_atual: estado.passo_atual,
      contexto: cloneSession(estado.contexto || {}),
      aguardando_validacao: estado.aguardando_validacao,
      contador_fallback: estado.contador_fallback,
      servico_selecionado: estado.servico_selecionado,
      protocolo_atual: estado.protocolo_atual,
    });
  };
  db.getCustomer = async () => null;

  try {
    const handler = buildHandler();
    const sent = [];
    handler._send = async (_client, _to, text) => { sent.push(text); };

    await handler._processInternal({ from: 'persisted-booking@c.us', body: '2' }, {});
    await handler.salvarEstado('persisted-booking@c.us');

    assert.equal(handler.getEstado('persisted-booking@c.us').etapa, 'pos_agendamento_finalizado');
    assert.equal(sessions.get('persisted-booking@c.us')?.etapa, 'pos_agendamento_finalizado');
    assert.match(sent[0], /Seu horário está confirmado/i);
    assert.match(sent[0], /digite menu/i);
    assert.equal(/Quer agendar um corte ou atendimento/i.test(sent[0]), false);
  } finally {
    db.getSession = originalGetSession;
    db.saveSession = originalSaveSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('persisted ask_more_booking option 1 keeps child name step without valid name', async () => {
  const sessions = new Map();
  const originalGetSession = db.getSession;
  const originalSaveSession = db.saveSession;
  const originalGetCustomer = db.getCustomer;

  sessions.set('persisted-child@c.us', {
    phone_id: 'persisted-child@c.us',
    nome: 'Cliente WhatsApp',
    etapa: 'ask_more_booking',
    fluxo_atual: null,
    passo_atual: 0,
    contexto: {},
    aguardando_validacao: null,
    contador_fallback: 0,
    servico_selecionado: null,
    protocolo_atual: null,
  });

  db.getSession = async (phoneId) => {
    const session = sessions.get(phoneId);
    return session ? cloneSession(session) : null;
  };
  db.saveSession = async (phoneId, estado) => {
    sessions.set(phoneId, {
      phone_id: phoneId,
      nome: estado.nome,
      etapa: estado.etapa,
      fluxo_atual: estado.fluxo_atual,
      passo_atual: estado.passo_atual,
      contexto: cloneSession(estado.contexto || {}),
      aguardando_validacao: estado.aguardando_validacao,
      contador_fallback: estado.contador_fallback,
      servico_selecionado: estado.servico_selecionado,
      protocolo_atual: estado.protocolo_atual,
    });
  };
  db.getCustomer = async () => null;

  try {
    const firstHandler = buildHandler();
    firstHandler._send = async () => {};

    await firstHandler._processInternal({ from: 'persisted-child@c.us', body: '1' }, {});
    await firstHandler.salvarEstado('persisted-child@c.us');

    assert.equal(sessions.get('persisted-child@c.us')?.etapa, 'child_name_input');

    const secondHandler = buildHandler();
    let started = false;
    secondHandler._startBookingFlow = async () => { started = true; };
    secondHandler._send = async () => {};

    await secondHandler._processInternal({ from: 'persisted-child@c.us', body: 'meu filho miguel' }, {});

    assert.equal(started, true);
    assert.equal(secondHandler.getEstado('persisted-child@c.us').etapa, 'booking_for_someone_else');
    assert.equal(secondHandler.getEstado('persisted-child@c.us').contexto.pending_booking_for.name, 'Miguel');
  } finally {
    db.getSession = originalGetSession;
    db.saveSession = originalSaveSession;
    db.getCustomer = originalGetCustomer;
  }
});

test('menu uses friendly fallback name for legacy placeholder customer', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Cliente WhatsApp', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._enviarMenu({}, 'u2', estado);

  assert.match(sent[0], /Parceiro\/a/);
  assert.equal(sent[0].includes('Cliente WhatsApp'), false);
});

test('menu uses real customer name when session has valid name', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Ana Maria', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._enviarMenu({}, 'u2', estado);

  assert.match(sent[0], /Ana Maria/);
  assert.equal(sent[0].includes('Parceiro/a'), false);
});

test('menu option 1 starts booking flow with a single guidance message', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'menu', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte' }];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getCustomer = async () => null;

  try {
    await handler._processInternal({ from: 'u2', body: '1' }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.match(sent[0], /Este é um agendamento automático/i);
  assert.match(sent[0], /1 - Corte/);
});

test('invalid service input re-renders service list without repeating booking guidance', async () => {
  const handler = buildHandler();
  const estado = { nome: null, etapa: 'menu', fluxo_atual: null, contexto: {} };
  const originalGetCustomer = db.getCustomer;
  const sent = [];
  handler.bookingService.canUserCreateBooking = async () => ({ allowed: true, activeBookings: 0 });
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte' }, { id: 'svc-2', name: 'Barba' }];
  handler._getServiceByInput = () => null;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getCustomer = async () => null;

  try {
    await handler._startBookingFlow({}, 'u2', estado);
    await handler._processBookingFlow({}, { from: 'u2' }, estado, 'texto invalido');
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.match(sent[0], /Este é um agendamento automático/i);
  assert.match(sent[1], /Qual serviço você deseja\?/i);
  assert.equal(/Este é um agendamento automático/i.test(sent[1]), false);
});

test('registered customer gets quick entry again from menu greeting', async () => {
  const handler = buildHandler();
  const originalGetCustomer = db.getCustomer;
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  db.getCustomer = async () => ({ phone_id: 'u1', name: 'Oslo' });
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler._enviarMenu = async () => { sent.push('MENU'); };

  try {
    await handler._processInternal({ from: 'u1', body: 'bom dia' }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.etapa, 'quick_confirm_service');
  assert.match(sent[0], /Vai ser corte hoje\?/);
  assert.equal(sent.includes('MENU'), false);
});

test('registered customer greeting uses normalized saved full name in quick entry', async () => {
  const handler = buildHandler();
  const originalGetCustomer = db.getCustomer;
  const estado = { nome: null, etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  db.getCustomer = async () => ({ phone_id: 'u1', name: 'ana maria' });
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler._enviarMenu = async () => { sent.push('MENU'); };

  try {
    await handler._processInternal({ from: 'u1', body: 'bom dia' }, {});
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(estado.nome, 'Ana Maria');
  assert.equal(estado.etapa, 'quick_confirm_service');
  assert.match(sent[0], /Oi, Ana Maria! Vai ser corte hoje\?/);
});

test('_getServiceByInput ignores non-service text and matches services with name field', () => {
  const handler = buildHandler();
  handler.configs.services = {
    lista: [
      { id: 'svc-1', name: 'Tapa total', ativo: true },
      { id: 'svc-2', name: 'Barba', ativo: true },
      { id: 'svc-3', name: 'Corte', ativo: true },
    ]
  };

  assert.equal(handler._getServiceByInput('oi'), null);
  assert.equal(handler._getServiceByInput('menu'), null);
  assert.equal(handler._getServiceByInput('barba')?.name, 'Barba');
  assert.equal(handler._getServiceByInput('corte')?.name, 'Corte');
});

test('booking flow textual service selection does not default to first service', async () => {
  const handler = buildHandler();
  const estado = {
    nome: null,
    etapa: 'menu',
    fluxo_atual: 'agendamento',
    contexto: {
      booking: {
        serviceId: null,
      }
    }
  };
  let selectedService = null;
  handler.configs.services = {
    lista: [
      { id: 'svc-1', name: 'Tapa total', duration_min: 60, ativo: true },
      { id: 'svc-2', name: 'Barba', duration_min: 30, ativo: true },
      { id: 'svc-3', name: 'Corte', duration_min: 30, ativo: true },
    ]
  };
  handler._sendBookingDateOptions = async (_client, _chatId, _estado, service) => {
    selectedService = service;
  };
  handler._send = async () => {};

  await handler._processBookingFlow({}, { from: 'u1' }, estado, 'barba');
  assert.equal(selectedService?.name, 'Barba');
  assert.equal(estado.contexto.booking.serviceId, 'svc-2');
});

test('tanto faz hides professional name in time options and specific keeps it', async () => {
  const handler = buildHandler();
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler.availabilityService.getAvailableTimes = async () => [
    { start: '09:00', professionalName: 'Davi' },
    { start: '09:30', professionalName: 'Luciano' }
  ];

  await handler._sendBookingTimeOptions({}, 'u1', { contexto: { booking: {} } }, { id: 'svc-1' }, '2026-06-01', null);
  assert.match(sent[0], /1 - 09:00/);
  assert.equal(sent[0].includes('(Davi)'), false);
  assert.equal(sent[0].includes('(Luciano)'), false);

  sent.length = 0;
  await handler._sendBookingTimeOptions({}, 'u1', { contexto: { booking: {} } }, { id: 'svc-1' }, '2026-06-01', 'luciano');
  assert.equal(sent[0].includes('(Davi)') || sent[0].includes('(Luciano)'), true);
});

test('time options with up to 9 slots show all without more option', async () => {
  const handler = buildHandler();
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
  ]);

  await handler._sendBookingTimeOptions({}, 'u1', { contexto: { booking: {} } }, { id: 'svc-1' }, '2026-06-01', null);
  assert.match(sent[0], /9 - 13:00/);
  assert.equal(sent[0].includes('0 - ...mais horários'), false);
});

test('time options paginate after 9 slots and keep global numbering', async () => {
  const handler = buildHandler();
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
    { start: '13:30' },
    { start: '14:00' },
  ]);

  const estado = { contexto: { booking: { timePage: 0 } } };
  await handler._sendBookingTimeOptions({}, 'u1', estado, { id: 'svc-1' }, '2026-06-01', null);

  assert.match(sent[0], /1 - 09:00/);
  assert.match(sent[0], /9 - 13:00/);
  assert.match(sent[0], /0 - \.\.\.mais horários/);
  assert.equal(sent[0].includes('10 - 13:30'), false);
});

test('entering 0 shows the next page of booking times', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
    { start: '13:30' },
    { start: '14:00' },
  ]);
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  const estado = {
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        date: '2026-06-01',
        professionalId: null,
        professionalName: 'Tanto faz',
        timeOptions: [],
        timePage: 0,
      }
    }
  };

  await handler._sendBookingTimeOptions({}, 'u1', estado, { id: 'svc-1', name: 'Corte', duration_min: 30 }, '2026-06-01', null);
  sent.length = 0;

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '0');

  assert.equal(estado.contexto.booking.timePage, 1);
  assert.match(sent[0], /10 - 13:30/);
  assert.match(sent[0], /11 - 14:00/);
});

test('last page does not show more option', async () => {
  const handler = buildHandler();
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
    { start: '13:30' },
  ]);

  const estado = { contexto: { booking: { timePage: 1 } } };
  await handler._sendBookingTimeOptions({}, 'u1', estado, { id: 'svc-1' }, '2026-06-01', null);

  assert.match(sent[0], /10 - 13:30/);
  assert.equal(sent[0].includes('0 - ...mais horários'), false);
});

test('after asking for more times, global selection still picks slot 3 from full list', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  const estado = {
    nome: 'Oslo',
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        date: '2026-06-01',
        professionalId: null,
        professionalName: 'Tanto faz',
        timeOptions: [
          { start: '09:00', end: '09:30' },
          { start: '09:30', end: '10:00' },
          { start: '10:00', end: '10:30' },
          { start: '10:30', end: '11:00' },
          { start: '11:00', end: '11:30' },
          { start: '11:30', end: '12:00' },
          { start: '12:00', end: '12:30' },
          { start: '12:30', end: '13:00' },
          { start: '13:00', end: '13:30' },
          { start: '13:30', end: '14:00' },
          { start: '14:00', end: '14:30' },
        ],
        timePage: 1,
      }
    }
  };

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '3');

  assert.equal(estado.contexto.booking.time, '10:00');
  assert.equal(estado.contexto.booking.slot.start, '10:00');
  assert.match(sent[0], /Hora: 10:00/);
});

test('after asking for more times, selecting 10 picks the tenth slot from full list', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  const estado = {
    nome: 'Oslo',
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        date: '2026-06-01',
        professionalId: null,
        professionalName: 'Tanto faz',
        timeOptions: [
          { start: '09:00', end: '09:30' },
          { start: '09:30', end: '10:00' },
          { start: '10:00', end: '10:30' },
          { start: '10:30', end: '11:00' },
          { start: '11:00', end: '11:30' },
          { start: '11:30', end: '12:00' },
          { start: '12:00', end: '12:30' },
          { start: '12:30', end: '13:00' },
          { start: '13:00', end: '13:30' },
          { start: '13:30', end: '14:00' },
          { start: '14:00', end: '14:30' },
        ],
        timePage: 1,
      }
    }
  };

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '10');

  assert.equal(estado.contexto.booking.time, '13:30');
  assert.equal(estado.contexto.booking.slot.start, '13:30');
  assert.match(sent[0], /Hora: 13:30/);
});

test('invalid time number above available range re-renders current page', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
    { start: '13:30' },
  ]);
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  const estado = {
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        date: '2026-06-01',
        professionalId: null,
        professionalName: 'Tanto faz',
        timeOptions: [{ start: 'placeholder' }],
        timePage: 1,
      }
    }
  };

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '11');

  assert.equal(estado.contexto.booking.time, undefined);
  assert.match(sent[0], /10 - 13:30/);
  assert.equal(sent[0].includes('0 - ...mais horários'), false);
});

test('entering 0 without next page does not select any slot and re-renders current page', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  handler.availabilityService.getAvailableTimes = async () => ([
    { start: '09:00' },
    { start: '09:30' },
    { start: '10:00' },
    { start: '10:30' },
    { start: '11:00' },
    { start: '11:30' },
    { start: '12:00' },
    { start: '12:30' },
    { start: '13:00' },
    { start: '13:30' },
  ]);
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };
  const estado = {
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        date: '2026-06-01',
        professionalId: null,
        professionalName: 'Tanto faz',
        timeOptions: [{ start: 'placeholder' }],
        timePage: 1,
      }
    }
  };

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '0');

  assert.equal(estado.contexto.booking.time, undefined);
  assert.equal(estado.contexto.booking.timePage, 1);
  assert.match(sent[0], /10 - 13:30/);
  assert.equal(sent[0].includes('0 - ...mais horários'), false);
});

test('gratitude in contextual state gets friendly response without opening menu', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'menu', fluxo_atual: null, contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  handler._enviarMenu = async () => { sent.push('MENU'); };

  await handler._processInternal({ from: 'u1', body: 'valeu' }, {});
  assert.equal(estado.etapa, 'menu');
  assert.equal(sent.includes('MENU'), false);
  assert.match(sent[0], /Por nada|Tamo junto|Disponha/i);
});

test('quick option 1 with valid history asks professional preference', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  const originalGetLast = db.getLastCompletedAppointmentByPhone;
  const sent = [];
  db.getLastCompletedAppointmentByPhone = async () => ({
    last_service: { id: 'svc-1', name: 'Corte' },
    last_professional: { id: 'davi', name: 'Davi', active: true },
    appointment_date: '2026-06-01'
  });
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getLastCompletedAppointmentByPhone = originalGetLast;
  }

  assert.equal(estado.etapa, 'quick_professional_preference');
  assert.match(sent[0], /último atendimento foi com Davi/i);
});

test('quick option 1 without history starts traditional booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  const originalGetLast = db.getLastCompletedAppointmentByPhone;
  let started = false;
  db.getLastCompletedAppointmentByPhone = async () => null;
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => { started = true; };
  handler._send = async () => {};

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getLastCompletedAppointmentByPhone = originalGetLast;
  }

  assert.equal(started, true);
  assert.equal(estado.etapa, 'menu');
});

test('quick option 1 with inactive professional starts traditional booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  const originalGetLast = db.getLastCompletedAppointmentByPhone;
  let started = false;
  db.getLastCompletedAppointmentByPhone = async () => ({
    last_service: { id: 'svc-1', name: 'Corte' },
    last_professional: { id: 'davi', name: 'Davi', active: false },
    appointment_date: '2026-06-01'
  });
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => { started = true; };
  handler._send = async () => {};

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getLastCompletedAppointmentByPhone = originalGetLast;
  }

  assert.equal(started, true);
});

test('quick option 1 with removed professional starts traditional booking flow', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_confirm_service', contexto: {} };
  const originalGetLast = db.getLastCompletedAppointmentByPhone;
  let started = false;
  db.getLastCompletedAppointmentByPhone = async () => ({
    last_service: { id: 'svc-1', name: 'Corte' },
    last_professional: { id: null, name: null, active: false },
    appointment_date: '2026-06-01'
  });
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => { started = true; };
  handler._send = async () => {};

  try {
    await handler._processInternal({ from: 'u1', body: '1' }, {});
  } finally {
    db.getLastCompletedAppointmentByPhone = originalGetLast;
  }

  assert.equal(started, true);
});

test('quick professional preference option 1 uses same professional and loads availability', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  const estado = {
    nome: 'Oslo',
    etapa: 'quick_professional_preference',
    contexto: {
      quick_last_completed: {
        last_service: { id: 'svc-9', name: 'Tapa total' },
        last_professional: { id: 'davi', name: 'Davi', active: true }
      },
      quick_selected_service: { id: 'svc-1', name: 'Corte', duration_min: 30 }
    }
  };
  const calls = [];
  handler.carregarEstado = async () => estado;
  handler._sendBookingDateOptions = async (_client, _to, _estado, service, professionalId) => {
    calls.push({ service, professionalId });
  };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: '1' }, {});
  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].service.name, 'Corte');
  assert.equal(calls[0].professionalId, 'davi');
  assert.equal(estado.contexto.booking.serviceName, 'Corte');
});

test('quick professional preference option 2 uses tanto faz and loads availability', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  const estado = {
    nome: 'Oslo',
    etapa: 'quick_professional_preference',
    contexto: {
      quick_last_completed: {
        last_service: { id: 'svc-9', name: 'Tapa total' },
        last_professional: { id: 'davi', name: 'Davi', active: true }
      },
      quick_selected_service: { id: 'svc-1', name: 'Corte', duration_min: 30 }
    }
  };
  const calls = [];
  handler.carregarEstado = async () => estado;
  handler._sendBookingDateOptions = async (_client, _to, _estado, service, professionalId) => {
    calls.push({ service, professionalId });
  };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: '2' }, {});
  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].service.name, 'Corte');
  assert.equal(calls[0].professionalId, null);
  assert.equal(estado.contexto.booking.professionalName, 'Tanto faz');
  assert.equal(estado.contexto.booking.serviceName, 'Corte');
});

test('quick professional preference option 3 keeps Corte and asks for another professional', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  handler.configs.company.staff = [{ id: 'luciano', name: 'Luciano', ativo: true }];
  const estado = {
    nome: 'Oslo',
    etapa: 'quick_professional_preference',
    contexto: {
      quick_last_completed: { last_service: { id: 'svc-9', name: 'Tapa total' }, last_professional: { id: 'davi', active: true } },
      quick_selected_service: { id: 'svc-1', name: 'Corte', duration_min: 30 },
    }
  };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '3' }, {});
  assert.equal(estado.contexto.booking.serviceName, 'Corte');
  assert.equal(estado.contexto.booking.professionalId, undefined);
  assert.match(sent[0], /Quer escolher um profissional\?/);
  assert.match(sent[0], /1 - Luciano/);
});

test('professional options respect service staff list before date is chosen', async () => {
  const handler = buildHandler();
  handler.configs.services = {
    lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true, professionals: ['luciano'] }]
  };
  handler.configs.company.staff = [
    { id: 'davi', name: 'Davi', ativo: true },
    { id: 'luciano', name: 'Luciano', ativo: true },
  ];
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._startBookingForService({}, 'u1', { contexto: {} }, handler.configs.services.lista[0]);

  assert.match(sent[0], /1 - Luciano/);
  assert.equal(sent[0].includes('Davi'), false);
});

test('professional options hide staff closed on selected date', async () => {
  const handler = buildHandler();
  const service = { id: 'svc-1', name: 'Corte', duration_min: 30 };
  handler.configs.company.staff = [
    { id: 'davi', name: 'Davi', ativo: true },
    { id: 'luciano', name: 'Luciano', ativo: true },
  ];
  handler.availabilityService.getAvailableProfessionalsForDate = async () => [{ id: 'luciano', name: 'Luciano' }];
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._sendBookingProfessionalOptions({}, 'u1', { contexto: { booking: {} } }, service, { date: '2026-06-27' });

  assert.match(sent[0], /1 - Luciano/);
  assert.equal(sent[0].includes('Davi'), false);
});

test('date-known professional reselection keeps closed staff out of the list', async () => {
  const handler = buildHandler();
  handler.configs.services = { lista: [{ id: 'svc-1', name: 'Corte', duration_min: 30, ativo: true }] };
  handler.configs.company.staff = [
    { id: 'davi', name: 'Davi', ativo: true },
    { id: 'luciano', name: 'Luciano', ativo: true },
  ];
  handler.availabilityService.getAvailableTimes = async (_payload) => [];
  handler.availabilityService.getAvailableProfessionalsForDate = async () => [{ id: 'luciano', name: 'Luciano' }];
  const estado = {
    contexto: {
      booking: {
        professionalId: 'davi',
        professionalName: 'Davi',
        timeOptions: [],
      }
    }
  };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._sendBookingTimeOptions({}, 'u1', estado, handler.configs.services.lista[0], '2026-06-27', 'davi');

  assert.equal(estado.contexto.booking.professionalId, undefined);
  assert.equal(sent[0].includes('Davi'), false);
  assert.match(sent[0], /1 - Luciano/);
});

test('menu command works during quick_professional_preference', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_professional_preference', contexto: {} };
  let menuShown = false;
  handler.carregarEstado = async () => estado;
  handler._enviarMenu = async () => { menuShown = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: 'menu' }, {});
  assert.equal(menuShown, true);
});

test('cancelar command works during quick_professional_preference', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'quick_professional_preference', fluxo_atual: 'agendamento', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: 'cancelar' }, {});
  assert.equal(estado.etapa, 'menu');
  assert.equal(estado.fluxo_atual, null);
  assert.match(sent[0], /Cancelado/);
});
