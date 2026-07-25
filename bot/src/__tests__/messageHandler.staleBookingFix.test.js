const test = require('node:test');
const assert = require('node:assert/strict');

const MessageHandler = require('../handlers/messageHandler');

function buildHandler() {
  const loader = { loadAll: async () => ({}) };
  const configs = {
    company: {
      empresa: { nome: "Viking's Barbearia" },
      booking_rules: { allow_professional_choice: true }
    },
    services: {
      lista: [
        { id: 'corte', nome: 'Corte', duracao_min: 30, ativo: true, valor: 40 },
        { id: 'barba', nome: 'Barba', duracao_min: 30, ativo: true, valor: 30 }
      ]
    },
    menu: {
      principal: [
        { id: 1, titulo: 'Agendamento', acao: 'iniciar_agendamento' },
        { id: 2, titulo: 'Serviços/Produtos', acao: 'mostrar_valores', node: 'servicos' }
      ]
    },
    messages: { greetings: { menu_principal: 'Menu Principal' } }
  };

  const handler = new MessageHandler(loader, configs);
  handler._delay = async () => {};
  handler._responderConversacional = (texto) => {
    if (texto.toLowerCase().includes('boa noite')) {
      return { texto: 'Opa! 👊 Tranquilo?', acao: 'mostrar_menu' };
    }
    return null;
  };
  handler._tryAI = async () => null;
  handler._notifyDashboard = async () => {};
  handler.bookingService = {
    canUserCreateBooking: async () => ({ allowed: true, activeBookings: 0 })
  };
  return handler;
}

test('greeting while in abandoned booking flow clears stale booking state and typing 1 prompts for service from scratch', async () => {
  const handler = buildHandler();
  const sent = [];

  // Estado inicial: agendamento antigo abandonado (com serviço, profissional e data já preenchidos)
  const estado = {
    id: 'user-stale-1',
    nome: 'Cliente Abandonou',
    etapa: 'menu',
    fluxo_atual: 'agendamento',
    passo_atual: 0,
    contexto: {
      booking: {
        serviceId: 'barba',
        serviceName: 'Barba',
        professionalId: 'luciano',
        professionalName: 'Luciano',
        date: '2026-07-25',
        time: null,
        slot: null,
        dateOptions: [],
        timeOptions: [],
        timePage: 0
      }
    }
  };

  handler.carregarEstado = async () => estado;
  handler.salvarEstado = async () => {};
  handler._send = async (_client, _to, text) => {
    sent.push(text);
    return true;
  };

  // Turno 1: Cliente envia "boa noite"
  const msgGreeting = { from: 'user-stale-1', body: 'boa noite', id: { _serialized: 'msg-1' } };
  await handler._processInternal(msgGreeting, {});

  // Validações do Turno 1
  assert.equal(sent.length, 1, 'Deve enviar exatamente 1 resposta no turno 1');
  assert.match(sent[0], /Menu Principal|Tranquilo/i, 'Deve exibir o Menu Principal');

  // CONFIRMAÇÕES CRÍTICAS DO HOTFIX:
  assert.equal(estado.fluxo_atual, null, 'fluxo_atual DEVE ser zerado para null ao exibir o menu');
  assert.equal(estado.contexto.booking, undefined, 'contexto.booking DEVE ser removido ao exibir o menu');

  // Turno 2: Cliente envia "1" (esperando iniciar novo agendamento)
  const msgOption1 = { from: 'user-stale-1', body: '1', id: { _serialized: 'msg-2' } };
  await handler._processInternal(msgOption1, {});

  // Validações do Turno 2
  assert.equal(sent.length, 2, 'Deve enviar a segunda resposta no turno 2');
  const responseText = sent[1];

  // A resposta DEVE perguntar o serviço do zero, NUNCA pular direto para horários
  assert.match(responseText, /Qual serviço você deseja/i, 'DEVE perguntar qual serviço o cliente deseja do zero');
  assert.doesNotMatch(responseText, /Estes são os horários disponíveis|09:00/i, 'NÃO pode pular para horários com o serviço antigo');
  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(estado.contexto.booking.serviceId, null, 'O novo agendamento deve iniciar com serviceId nulo');
});
