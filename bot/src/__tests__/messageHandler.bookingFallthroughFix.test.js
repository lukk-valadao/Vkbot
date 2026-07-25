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
      corte: { id: 'corte', nome: 'Corte', duracao_min: 30, ativo: true, valor: 50 }
    },
    menu: {
      principal: [
        { id: 1, titulo: 'Agendamento', acao: 'iniciar_agendamento' },
        { id: 2, titulo: 'Serviços/Produtos', acao: 'mostrar_valores', node: 'servicos' }
      ]
    },
    messages: { greetings: { menu_principal: 'Menu' } }
  };

  const handler = new MessageHandler(loader, configs);
  handler._delay = async () => {};
  handler._responderConversacional = () => null;
  handler._tryAI = async () => null;
  handler._notifyDashboard = async () => {};
  handler.availabilityService = {
    getAvailableDates: async () => [{ value: '2026-07-25', label: 'Sábado (25/07)' }],
    getAvailableTimes: async () => [{ start: '10:00', professionalId: 'p1', professionalName: 'Luciano' }]
  };
  handler._getStaffList = () => [
    { id: 'p1', nome: 'Luciano' }
  ];
  return handler;
}

test('booking flow option 2 in professional step advances to date selection and NEVER triggers sales submenu', async () => {
  const handler = buildHandler();
  const sent = [];

  // Configura estado do usuário no meio do agendamento (aguardando profissional)
  const estado = {
    id: 'user-test-1',
    nome: 'Cliente Teste',
    etapa: 'menu',
    fluxo_atual: 'agendamento',
    passo_atual: 0,
    contexto: {
      booking: {
        serviceId: 'corte',
        serviceName: 'Corte',
        durationMin: 30,
        professionalId: undefined, // Aguardando escolha de profissional
        date: null,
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

  // Usuário envia "2" (que corresponde a "Tanto faz" no prompt de profissional com 1 profissional)
  const msg = { from: 'user-test-1', body: '2', id: { _serialized: 'msg-test-1' } };
  await handler._processInternal(msg, {});

  // Validações
  assert.equal(sent.length, 1, 'Deve enviar exatamente 1 resposta');
  const responseText = sent[0];
  
  // A resposta DEVE ser do fluxo de agendamento (escolha de data)
  assert.match(responseText, /Escolha uma data|Sábado/i, 'A resposta deve ser a seleção de datas do agendamento');
  
  // A resposta NUNCA pode ser o submenu de vendas ou produtos/promoções
  assert.doesNotMatch(responseText, /Produtos|Promoções|Submenu|como posso te ajudar/i, 'NÃO deve conter o submenu de vendas');

  // Estado deve ter sido atualizado para escolha de data do agendamento
  assert.equal(estado.fluxo_atual, 'agendamento');
  assert.equal(estado.contexto.booking.professionalName, 'Tanto faz');
  assert.equal(estado.contexto.booking.dateOptions.length, 1);
});
