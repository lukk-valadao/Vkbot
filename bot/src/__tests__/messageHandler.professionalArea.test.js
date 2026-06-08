const test = require('node:test');
const assert = require('node:assert/strict');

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
  return handler;
}

test('professional agenda entries render in multiline pt-BR format', () => {
  const handler = buildHandler();
  const rendered = handler._formatProfessionalAgendaEntries([{
    appointment_date: '2026-06-08',
    appointment_time: '17:30:00',
    customer_name: 'Luko',
    service_name: 'Barba',
    status: 'scheduled',
  }]);

  assert.match(rendered, /^1\. seg\., 08\/06 às 17:30/m);
  assert.match(rendered, /👤 Cliente: Luko/);
  assert.match(rendered, /✂️ Serviço: Barba/);
  assert.match(rendered, /📌 Status: Agendado/);
});

test('professional menu option 4 shows zeroed daily finance and 0 returns to menu', async () => {
  const handler = buildHandler();
  const originalGetFinance = db.getProfessionalFinanceSummary;
  const estado = {
    nome: 'barba Negra',
    etapa: 'aguardando_area_profissional_submenu',
    contexto: {
      professional_session: {
        professional_id: 'prof-001',
        professional_name: 'barba Negra',
      },
    },
  };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getProfessionalFinanceSummary = async () => ({
    summary: {
      professional_name: 'barba Negra',
      total_atendimentos: 0,
      valor_bruto: 0,
      comissao: 0,
      liquido: 0,
      ticket_medio: 0,
    },
    services: [],
  });

  try {
    await handler._processInternal({ from: 'pro-1', body: '4' }, {});
    assert.equal(estado.etapa, 'aguardando_area_profissional_retorno');
    assert.match(sent[0], /Faturamento de Hoje/);
    assert.match(sent[0], /Atendimentos concluídos: 0/);
    assert.match(sent[0], /• Nenhum serviço concluído ainda\./);

    sent.length = 0;
    await handler._processInternal({ from: 'pro-1', body: '0' }, {});
    assert.equal(estado.etapa, 'aguardando_area_profissional_submenu');
    assert.match(sent[0], /4️⃣ Faturamento de hoje/);
    assert.match(sent[0], /5️⃣ Faturamento da semana/);
  } finally {
    db.getProfessionalFinanceSummary = originalGetFinance;
  }
});

test('professional menu option 5 shows ranked weekly services and period', async () => {
  const handler = buildHandler();
  const originalGetFinance = db.getProfessionalFinanceSummary;
  const estado = {
    nome: 'barba Negra',
    etapa: 'aguardando_area_profissional_submenu',
    contexto: {
      professional_session: {
        professional_id: 'prof-001',
        professional_name: 'barba Negra',
      },
    },
  };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.getProfessionalFinanceSummary = async () => ({
    summary: {
      professional_name: 'barba Negra',
      total_atendimentos: 3,
      valor_bruto: 210,
      comissao: 90,
      liquido: 90,
      ticket_medio: 70,
    },
    services: [
      { service_name: 'Corte', quantity: 3 },
      { service_name: 'Barba', quantity: 2 },
      { service_name: 'Combo', quantity: 1 },
      { service_name: 'Sobrancelha', quantity: 1 },
    ],
  });

  try {
    await handler._processInternal({ from: 'pro-1', body: '5' }, {});
    assert.equal(estado.etapa, 'aguardando_area_profissional_retorno');
    assert.match(sent[0], /Faturamento da Semana/);
    assert.match(sent[0], /1\. Corte \(3\)/);
    assert.match(sent[0], /2\. Barba \(2\)/);
    assert.match(sent[0], /3\. Combo \(1\)/);
    assert.match(sent[0], /Período:/);
  } finally {
    db.getProfessionalFinanceSummary = originalGetFinance;
  }
});

test('professional auth takes priority over stale booking flow and opens menu after valid password', async () => {
  const handler = buildHandler();
  const originalAuth = db.authenticateProfessionalSession;
  const estado = {
    nome: 'Luciano',
    etapa: 'autenticacao_area_profissional',
    fluxo_atual: 'agendamento',
    contexto: {
      professional_candidate: {
        professional_id: 'prof-001',
        professional_name: 'Luciano',
        user_id: 'user-001',
        user_name: 'Luciano',
        lookup_phone: '5541995662156',
      },
    },
  };
  const sent = [];
  handler.carregarEstado = async () => estado;
  handler._send = async (_client, _to, text) => { sent.push(text); };
  db.authenticateProfessionalSession = async () => ({
    professional_id: 'prof-001',
    professional_name: 'Luciano',
    user_id: 'user-001',
    user_name: 'Luciano',
  });

  try {
    await handler._processInternal({ from: 'pro-1', body: 'Luciano@2026!' }, {});
    assert.equal(estado.etapa, 'aguardando_area_profissional_submenu');
    assert.equal(estado.fluxo_atual, null);
    assert.match(sent[0], /Menu do Profissional/);
    assert.match(sent[0], /Agenda de hoje/);
    assert.match(sent[0], /Faturamento da semana/);
  } finally {
    db.authenticateProfessionalSession = originalAuth;
  }
});
