const test = require('node:test');
const assert = require('node:assert/strict');

const { buildDailyReportPdf } = require('../services/dailyReportPdfService');

test('buildDailyReportPdf returns a valid PDF buffer', async () => {
  const report = {
    date: '2026-06-09',
    timezone: 'America/Sao_Paulo',
    company: {
      name: 'Barbearia Estilo & Navalha',
      phone: '5511999998888',
      address: 'Av. Principal, 450 - Centro',
      instagram: '@estiloenavalha',
    },
    summary: {
      completed_count: 12,
      cancelled_count: 2,
      no_show_count: 1,
      scheduled_tomorrow_count: 8,
    },
    finance: {
      gross: 980.5,
      commissions: 320.25,
      company_net: 660.25,
      average_ticket: 81.71,
    },
    professionals: [
      {
        id: 'prof-1',
        name: 'Ana',
        completed_count: 6,
        gross: 480.5,
        commissions: 160.25,
        company_net: 320.25,
      },
    ],
    services: [
      { description: 'Corte', quantity: 8, gross: 560 },
    ],
    products: [
      { description: 'Pomada', quantity: 3, gross: 120.5 },
    ],
    tomorrowSchedule: [
      {
        appointment_id: 'appt-amanha-1',
        time: '09:00',
        customer_name: 'Carlos',
        service_name: 'Barba',
        professional_name: 'Ana',
        status: 'scheduled',
      },
    ],
    alerts: ['Cancelamentos acima do normal.'],
  };

  const pdfBuffer = await buildDailyReportPdf(report);

  assert.equal(Buffer.isBuffer(pdfBuffer), true);
  assert.ok(pdfBuffer.length > 500);
  assert.equal(pdfBuffer.slice(0, 4).toString('utf8'), '%PDF');
});
