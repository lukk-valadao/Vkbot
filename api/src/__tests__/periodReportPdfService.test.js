const test = require('node:test');
const assert = require('node:assert/strict');

const { buildPeriodReportPdf } = require('../services/periodReportPdfService');

test('buildPeriodReportPdf returns a valid PDF buffer', async () => {
  const report = {
    period: {
      startDate: '2026-06-01',
      endDate: '2026-06-10',
    },
    issued_at: '2026-06-28T12:00:00.000Z',
    timezone: 'America/Sao_Paulo',
    company: {
      name: 'Barbearia Estilo & Navalha',
      phone: '5511999998888',
      address: 'Av. Principal, 450 - Centro',
      instagram: '@estiloenavalha',
    },
    summary: {
      total_atendimentos: 16,
      faturamento_bruto: 1980.5,
      comissao_total_pagar: 620.25,
      receita_liquida_empresa: 1360.25,
      ticket_medio: 123.78,
      vendas_servicos: 1450,
      vendas_produtos: 530.5,
    },
    professionals: [
      {
        professional_id: 'prof-1',
        professional_name: 'Ana',
        total_atendimentos: 9,
        faturamento_bruto: 1080.5,
        comissao_total_pagar: 360.25,
        receita_liquida_empresa: 720.25,
        ticket_medio: 120.05,
      },
    ],
    item_types: [
      { item_type: 'service', quantity_sold: 12, gross_amount: 1450, commission_amount: 520, company_net_amount: 930 },
      { item_type: 'product', quantity_sold: 7, gross_amount: 530.5, commission_amount: 100.25, company_net_amount: 430.25 },
    ],
    metadata: {
      rule_note: 'Dados seguem a mesma regra de /api/finance/stats, considerando agendamentos com status confirmed e completed.',
    },
  };

  const pdfBuffer = await buildPeriodReportPdf(report);

  assert.equal(Buffer.isBuffer(pdfBuffer), true);
  assert.ok(pdfBuffer.length > 500);
  assert.equal(pdfBuffer.slice(0, 4).toString('utf8'), '%PDF');
});
