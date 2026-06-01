const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../services/DatabaseService');

test('getLastCompletedAppointmentByPhone returns normalized last completed appointment', async () => {
  const originalQuery = db.pool.query;
  db.pool.query = async (text, params) => {
    assert.match(text, /FROM appointments a/);
    assert.equal(params[0], '5511999990000@c.us');
    return {
      rowCount: 1,
      rows: [{
        id: 'appt-1',
        phone_id: '5511999990000@c.us',
        customer_name: 'Oslo',
        service_id: 'svc-1',
        service_name: 'Corte',
        professional_id: 'davi',
        professional_name: 'Davi',
        appointment_date: '2026-06-01',
        appointment_time: '10:00:00',
        last_service_name: 'Corte',
        last_professional_name: 'Davi',
        last_professional_active: true,
      }]
    };
  };

  try {
    const result = await db.getLastCompletedAppointmentByPhone('5511999990000@c.us');
    assert.equal(result.appointment_id, 'appt-1');
    assert.equal(result.last_service.id, 'svc-1');
    assert.equal(result.last_service.name, 'Corte');
    assert.equal(result.last_professional.id, 'davi');
    assert.equal(result.last_professional.name, 'Davi');
    assert.equal(result.last_professional.active, true);
  } finally {
    db.pool.query = originalQuery;
  }
});

test('getLastCompletedAppointmentByPhone returns null when no history', async () => {
  const originalQuery = db.pool.query;
  db.pool.query = async () => ({ rowCount: 0, rows: [] });

  try {
    const result = await db.getLastCompletedAppointmentByPhone('no-history@c.us');
    assert.equal(result, null);
  } finally {
    db.pool.query = originalQuery;
  }
});
