const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeAppointmentItemPayload,
  buildAppointmentFinancialItems,
} = require('../services/appointmentFinancialService');

test('normalizeAppointmentItemPayload maps legacy name/price payload to financial item', () => {
  const normalized = normalizeAppointmentItemPayload({ name: 'Pomada', price: 35.5 }, 'appt-123', 'prof-123');

  assert.equal(normalized.item_type, 'product');
  assert.equal(normalized.item_id, null);
  assert.equal(normalized.description, 'Pomada');
  assert.equal(normalized.quantity, 1);
  assert.equal(normalized.unit_price, 35.5);
  assert.equal(normalized.professional_id, 'prof-123');
  assert.equal(normalized.appointment_id, 'appt-123');
});

test('buildAppointmentFinancialItems computes service and legacy item totals with catalog commissions', async () => {
  const mockClient = {
    query: async (text, params) => {
      if (text.includes('FROM professionals')) {
        return { rowCount: 1, rows: [{ default_service_commission_percent: 30, default_product_commission_percent: 10 }] };
      }
      if (text.includes('FROM services')) {
        return { rowCount: 1, rows: [{ commission_percent: 20 }] };
      }
      if (text.includes('FROM products')) {
        return { rowCount: 1, rows: [{ commission_percent: 15 }] };
      }
      throw new Error(`Unexpected query: ${text}`);
    },
  };

  const appointment = {
    id: 'appt-001',
    service_id: 'svc-001',
    service_name: 'Corte',
    price: 100.0,
    professional_id: 'prof-001',
    items: [{ name: 'Pomada', price: 20.0 }],
  };

  const financials = await buildAppointmentFinancialItems(mockClient, appointment);

  assert.equal(financials.total_gross_amount, 120.0);
  assert.equal(financials.total_commission_amount, 22.0);
  assert.equal(financials.total_company_net_amount, 98.0);
  assert.equal(financials.service_gross_amount, 100.0);
  assert.equal(financials.product_gross_amount, 20.0);
  assert.equal(financials.service_commission_amount, 20.0);
  assert.equal(financials.product_commission_amount, 2.0);
  assert.equal(financials.items.length, 2);
  assert.equal(financials.items[0].item_type, 'service');
  assert.equal(financials.items[1].item_type, 'product');
});

test('buildAppointmentFinancialItems falls back to global defaults when no catalog or professional commission exists', async () => {
  const mockClient = {
    query: async (text) => {
      if (text.includes('FROM professionals')) {
        return { rowCount: 1, rows: [{}] };
      }
      if (text.includes('FROM services') || text.includes('FROM products')) {
        return { rowCount: 0, rows: [] };
      }
      throw new Error(`Unexpected query: ${text}`);
    },
  };

  const appointment = {
    id: 'appt-002',
    service_id: 'svc-002',
    service_name: 'Barba',
    price: 40.0,
    professional_id: 'prof-002',
    items: [{ name: 'Pomada', price: 20.0 }],
  };

  const financials = await buildAppointmentFinancialItems(mockClient, appointment);

  assert.equal(financials.items[0].commission_percent, 50.0);
  assert.equal(financials.items[1].commission_percent, 10.0);
  assert.equal(financials.total_gross_amount, 60.0);
  assert.equal(financials.total_commission_amount, 22.0);
  assert.equal(financials.total_company_net_amount, 38.0);
});
