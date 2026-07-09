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

function buildConfirmedBookingState(nome = null) {
  return {
    nome,
    etapa: 'menu',
    fluxo_atual: 'agendamento',
    contexto: {
      booking: {
        serviceId: 'svc-1',
        serviceName: 'Corte',
        professionalId: 'davi',
        professionalName: 'Davi',
        date: '2026-06-01',
        time: '10:00',
        slot: { start: '10:00', professionalId: 'davi' },
        bookingFor: null
      }
    }
  };
}

function setupBookingDependencies(handler) {
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte', duration_min: 30, price: 60 }];
  handler.availabilityService.getAvailableTimes = async () => [{ start: '10:00', professionalId: 'davi', professionalName: 'Davi', date: '2026-06-01' }];
}

test('whatsapp resolver ignores lid contact id when real number is unavailable', async () => {
  const handler = buildHandler();
  const whatsapp = await handler._resolveWhatsAppFromMessage({
    from: '126169613631638@lid',
    getContact: async () => ({
      id: {
        user: '126169613631638',
        server: 'lid',
        _serialized: '126169613631638@lid'
      }
    })
  });

  assert.equal(whatsapp, null);
});

test('after booking confirmation asks if wants to book for someone else', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState('Oslo');
  setupBookingDependencies(handler);
  const originalGetCustomer = db.getCustomer;
  db.getCustomer = async () => ({ phone_id: 'u1', name: 'Oslo' });
  const calls = [];
  handler.bookingService.createBooking = async (payload) => { calls.push(payload); };
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: 'u1' }, estado, '1');
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(calls.length, 1);
  assert.equal(estado.etapa, 'ask_more_booking');
  assert.match(sent[0], /Quer marcar mais alguém\?/);
});

test('ask_more_booking option 2 ends normally', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'ask_more_booking', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '2' }, {});
  assert.equal(estado.etapa, 'pos_agendamento_finalizado');
  assert.match(sent[0], /Seu horário está confirmado/);
  assert.match(sent[0], /digite menu/i);
});

test('post-booking option 2 uses confirmed real customer name', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Ana Maria', etapa: 'ask_more_booking', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '2' }, {});

  assert.equal(estado.etapa, 'pos_agendamento_finalizado');
  assert.match(sent[0], /Perfeito, Ana Maria!/);
  assert.equal(sent[0].includes('Parceiro/a'), false);
});

test('ask_more_booking option 1 asks dependent name', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'ask_more_booking', contexto: {} };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processInternal({ from: 'u1', body: '1' }, {});
  assert.equal(estado.etapa, 'child_name_input');
  assert.match(sent[0], /Qual o nome da pessoa/);
});

test('child_name_input starts booking_for_someone_else and keeps principal data', async () => {
  const handler = buildHandler();
  const estado = { nome: 'Oslo', etapa: 'child_name_input', contexto: {} };
  let started = false;
  handler.carregarEstado = async () => estado;
  handler._startBookingFlow = async () => { started = true; };
  handler._send = async () => {};

  await handler._processInternal({ from: 'u1', body: 'meu filho miguel' }, {});
  assert.equal(started, true);
  assert.equal(estado.etapa, 'booking_for_someone_else');
  assert.equal(estado.nome, 'Oslo');
  assert.equal(estado.contexto.pending_booking_for.name, 'Miguel');
  assert.equal(estado.contexto.pending_booking_for.relation_hint, 'filho');
});

test('menu and cancelar work during multi-booking states', async () => {
  const handler = buildHandler();
  const sent = [];
  handler._send = async (_client, _to, text) => { sent.push(text); };

  const estadoMenu = { nome: 'Oslo', etapa: 'child_name_input', contexto: {} };
  handler.carregarEstado = async () => estadoMenu;
  handler._enviarMenu = async () => { sent.push('MENU'); };
  await handler._processInternal({ from: 'u1', body: 'menu' }, {});
  assert.equal(sent.includes('MENU'), true);

  const estadoCancel = { nome: 'Oslo', etapa: 'ask_more_booking', fluxo_atual: 'agendamento', contexto: {} };
  handler.carregarEstado = async () => estadoCancel;
  await handler._processInternal({ from: 'u1', body: 'cancelar' }, {});
  assert.equal(estadoCancel.etapa, 'menu');
  assert.equal(estadoCancel.fluxo_atual, null);
});

test('two sequential bookings keep phone_id and set dependent notes on second booking', async () => {
  const handler = buildHandler();
  const created = [];
  handler.bookingService.createBooking = async (payload) => { created.push(payload); };
  handler._send = async () => {};
  handler._getServicesList = () => [{ id: 'svc-1', name: 'Corte', duration_min: 30, price: 60 }];
  handler.availabilityService.getAvailableTimes = async () => [{ start: '10:00', professionalId: 'davi', professionalName: 'Davi', date: '2026-06-01' }];
  const originalGetCustomer = db.getCustomer;
  db.getCustomer = async () => ({ phone_id: 'u1', name: 'Oslo' });

  try {
    const estado1 = {
      nome: 'Oslo',
      etapa: 'menu',
      fluxo_atual: 'agendamento',
      contexto: {
        booking: {
          serviceId: 'svc-1',
          serviceName: 'Corte',
          professionalId: 'davi',
          professionalName: 'Davi',
          date: '2026-06-01',
          time: '10:00',
          slot: { start: '10:00', professionalId: 'davi' },
          bookingFor: null
        }
      }
    };
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado1, '1');

    const estado2 = {
      nome: 'Oslo',
      etapa: 'menu',
      fluxo_atual: 'agendamento',
      contexto: {
        booking: {
          serviceId: 'svc-1',
          serviceName: 'Corte',
          professionalId: 'davi',
          professionalName: 'Davi',
          date: '2026-06-01',
          time: '10:00',
          slot: { start: '10:00', professionalId: 'davi' },
          bookingFor: { name: 'Miguel', relation_hint: 'dependente' }
        }
      }
    };
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado2, '1');
  } finally {
    db.getCustomer = originalGetCustomer;
  }

  assert.equal(created.length, 2);
  assert.equal(created[0].userId, '5511999990000@c.us');
  assert.equal(created[0].bookingFor, null);
  assert.equal(created[1].userId, '5511999990000@c.us');
  assert.equal(created[1].bookingFor.name, 'Miguel');
  assert.equal(created[1].bookingFor.relation_hint, 'dependente');
});

test('first booking for new customer with WhatsApp name asks confirmation before creating appointment', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  setupBookingDependencies(handler);
  const originalGetCustomer = db.getCustomer;
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let savedCustomer = null;
  let createdBooking = null;

  db.getCustomer = async () => null;
  db.saveCustomer = async (payload) => { savedCustomer = payload; return payload; };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, {
      from: '5511999990000@c.us',
      getContact: async () => ({ pushname: 'ana maria', number: '5511999990000' })
    }, estado, '1');
  } finally {
    db.getCustomer = originalGetCustomer;
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(savedCustomer, null);
  assert.equal(createdBooking, null);
  assert.equal(estado.etapa, 'confirmar_nome_agendamento');
  assert.equal(estado.contexto.booking.suggestedCustomerName, 'Ana Maria');
  assert.match(sent[0], /Encontrei este nome para seu atendimento: Ana Maria/);
});

test('booking name confirmation option 1 saves extracted name and creates appointment', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'confirmar_nome_agendamento';
  estado.contexto.booking.suggestedCustomerName = 'Ana Maria';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let savedCustomer = null;
  let createdBooking = null;

  db.saveCustomer = async (payload) => { savedCustomer = payload; return payload; };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, {
      from: '126169613631638@lid',
      getContact: async () => ({ number: '5511999990000' })
    }, estado, '1');
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(savedCustomer.phone_id, '126169613631638@lid');
  assert.equal(savedCustomer.name, 'Ana Maria');
  assert.equal(savedCustomer.whatsapp, '5511999990000');
  assert.equal(savedCustomer.password_hash, undefined);
  assert.equal(createdBooking.estado.nome, 'Ana Maria');
  assert.equal(createdBooking.userId, '126169613631638@lid');
  assert.equal(createdBooking.estado.contexto.telefone, '5511999990000');
  assert.equal(estado.etapa, 'ask_more_booking');
  assert.match(sent[0], /Agendamento confirmado/i);
  assert.equal(/PIN|senha/i.test(sent[0]), false);
});

test('booking name confirmation continues when whatsapp enrichment conflicts for lid customer', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'confirmar_nome_agendamento';
  estado.contexto.booking.suggestedCustomerName = 'Ana Maria';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const originalWarn = console.warn;
  const sent = [];
  const saveCalls = [];
  const warnings = [];
  let createdBooking = null;

  db.saveCustomer = async (payload) => {
    saveCalls.push(payload);
    if (saveCalls.length === 1) {
      const error = new Error('phone_already_in_use');
      error.code = 'PHONE_ALREADY_IN_USE';
      error.owner = { owner_type: 'professional', owner_id: 'luciano_1780355735040' };
      throw error;
    }
    return payload;
  };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };
  console.warn = (...args) => { warnings.push(args); };

  try {
    await handler._processBookingFlow({}, {
      from: '126169613631638@lid',
      getContact: async () => ({ number: '5511999990000' })
    }, estado, '1');
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
    console.warn = originalWarn;
  }

  assert.equal(saveCalls.length, 2);
  assert.equal(saveCalls[0].phone_id, '126169613631638@lid');
  assert.equal(saveCalls[0].whatsapp, '5511999990000');
  assert.equal(saveCalls[1].phone_id, '126169613631638@lid');
  assert.equal(saveCalls[1].whatsapp, null);
  assert.deepEqual(saveCalls[1].metadata, {});
  assert.equal(warnings.length, 1);
  assert.match(warnings[0][0], /WhatsApp already linked to another record/);
  assert.equal(createdBooking.userId, '126169613631638@lid');
  assert.equal(createdBooking.estado.nome, 'Ana Maria');
  assert.equal(createdBooking.estado.contexto.telefone, undefined);
  assert.equal(estado.etapa, 'ask_more_booking');
  assert.match(sent[0], /Agendamento confirmado/i);
  assert.equal(/problema técnico/i.test(sent[0]), false);
});

test('existing customer booking uses saved whatsapp and keeps lid phone_id', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState('Oslo');
  setupBookingDependencies(handler);
  const originalGetCustomer = db.getCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let createdBooking = null;

  db.getCustomer = async () => ({
    phone_id: '126169613631638@lid',
    name: 'Oslo',
    whatsapp: '41995662156'
  });
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: '126169613631638@lid' }, estado, '1');
  } finally {
    db.getCustomer = originalGetCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(createdBooking.userId, '126169613631638@lid');
  assert.equal(createdBooking.estado.contexto.telefone, '5541995662156');
  assert.equal(estado.etapa, 'ask_more_booking');
  assert.match(sent[0], /Agendamento confirmado/i);
});

test('after extracted name confirmation next post-booking message uses confirmed name', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'confirmar_nome_agendamento';
  estado.contexto.booking.suggestedCustomerName = 'Ana Maria';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];

  db.saveCustomer = async (payload) => payload;
  handler.bookingService.createBooking = async () => {};
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado, '1');
    await handler._processInternal({ from: '5511999990000@c.us', body: '2' }, {});
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.match(sent[1], /Perfeito, Ana Maria!/);
});

test('booking name confirmation option 2 asks manual name', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'confirmar_nome_agendamento';
  estado.contexto.booking.suggestedCustomerName = 'Ana Maria';
  const sent = [];
  let createdBooking = null;

  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  await handler._processBookingFlow({}, { from: 'u1' }, estado, '2');

  assert.equal(createdBooking, null);
  assert.equal(estado.etapa, 'coletar_nome_agendamento');
  assert.match(sent[0], /Como você quer que seu nome apareça no agendamento/);
});

test('manual valid booking name is saved and used in appointment', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'coletar_nome_agendamento';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let savedCustomer = null;
  let createdBooking = null;

  db.saveCustomer = async (payload) => { savedCustomer = payload; return payload; };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado, 'carlos eduardo');
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(savedCustomer.name, 'Carlos Eduardo');
  assert.equal(createdBooking.estado.nome, 'Carlos Eduardo');
  assert.equal(estado.etapa, 'ask_more_booking');
  assert.match(sent[0], /Agendamento confirmado/i);
});

test('after manual name collection next post-booking message uses manual name', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'coletar_nome_agendamento';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];

  db.saveCustomer = async (payload) => payload;
  handler.bookingService.createBooking = async () => {};
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado, 'carlos eduardo');
    await handler._processInternal({ from: '5511999990000@c.us', body: '2' }, {});
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.match(sent[1], /Perfeito, Carlos Eduardo!/);
});

test('manual invalid booking name asks again and does not create appointment', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState(null);
  estado.etapa = 'coletar_nome_agendamento';
  setupBookingDependencies(handler);
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let savedCustomer = null;
  let createdBooking = null;

  db.saveCustomer = async (payload) => { savedCustomer = payload; return payload; };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, { from: '5511999990000@c.us' }, estado, 'Parceiro/a');
  } finally {
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(savedCustomer, null);
  assert.equal(createdBooking, null);
  assert.equal(estado.etapa, 'coletar_nome_agendamento');
  assert.match(sent[0], /não consegui usar esse nome/i);
});

test('first booking without valid WhatsApp name asks manual name and does not save placeholder', async () => {
  const handler = buildHandler();
  const estado = buildConfirmedBookingState('Cliente WhatsApp');
  setupBookingDependencies(handler);
  const originalGetCustomer = db.getCustomer;
  const originalSaveCustomer = db.saveCustomer;
  const originalCreateBooking = handler.bookingService.createBooking;
  const sent = [];
  let savedCustomer = null;
  let createdBooking = null;

  db.getCustomer = async () => null;
  db.saveCustomer = async (payload) => { savedCustomer = payload; return payload; };
  handler.bookingService.createBooking = async (payload) => { createdBooking = payload; };
  handler._send = async (_client, _to, text) => { sent.push(text); };

  try {
    await handler._processBookingFlow({}, {
      from: '5511999990000@c.us',
      getContact: async () => ({ pushname: 'Cliente WhatsApp', name: '5511999990000' })
    }, estado, '1');
  } finally {
    db.getCustomer = originalGetCustomer;
    db.saveCustomer = originalSaveCustomer;
    handler.bookingService.createBooking = originalCreateBooking;
  }

  assert.equal(savedCustomer, null);
  assert.equal(createdBooking, null);
  assert.equal(estado.nome, null);
  assert.equal(estado.etapa, 'coletar_nome_agendamento');
  assert.match(sent[0], /Como você quer que seu nome apareça no agendamento/);
});
