const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';

const { app, setPoolForTesting } = require('../server');

function normalizeSql(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function createFakePool({
  services = [],
  professionals = [],
  appointments = [],
  blockedSlots = [],
  settings = {},
} = {}) {
  const state = {
    services: services.map((service) => ({ ...service })),
    professionals: professionals.map((professional) => ({ ...professional })),
    appointments: appointments.map((appointment) => ({ ...appointment })),
    blockedSlots: blockedSlots.map((block) => ({ ...block })),
    settings: { ...settings },
    currentRound: 1,
    assignments: [],
  };

  const pool = {
    state,
    async query(sql, params = []) {
      const normalized = normalizeSql(sql);

      if (normalized === 'begin' || normalized === 'commit' || normalized === 'rollback') {
        return { rowCount: 0, rows: [] };
      }

      if (normalized.includes("from settings") && normalized.includes("category = 'company'")) {
        return {
          rowCount: Object.keys(state.settings).length,
          rows: Object.entries(state.settings).map(([key, value]) => ({ key, value })),
        };
      }

      if (normalized.includes('select name, price, duration_min from services where id = $1')) {
        const service = state.services.find((item) => item.id === params[0]);
        return { rowCount: service ? 1 : 0, rows: service ? [service] : [] };
      }

      if (normalized.includes('select id, name, working_hours, company_id from professionals')) {
        let rows = state.professionals.filter((professional) => professional.active !== false);

        if (normalized.includes('company_id =')) {
          const companyId = params[0];
          rows = rows.filter((professional) => professional.company_id === companyId);
        }

        if (normalized.includes('id = any')) {
          const candidateIds = params.find((value) => Array.isArray(value));
          rows = rows.filter((professional) => candidateIds.includes(professional.id));
        }

        if (normalized.includes('id = $')) {
          const explicitId = params.find((value) => typeof value === 'string' && value !== 'company-1');
          if (explicitId) rows = rows.filter((professional) => professional.id === explicitId);
        }

        return {
          rowCount: rows.length,
          rows: rows.map((professional) => ({
            id: professional.id,
            name: professional.name,
            working_hours: professional.working_hours || {},
            company_id: professional.company_id || null,
          })),
        };
      }

      if (normalized.includes('select id, name from professionals where')) {
        let rows = state.professionals.filter((professional) => professional.active !== false);

        if (normalized.includes('company_id =')) {
          const companyId = params[0];
          rows = rows.filter((professional) => professional.company_id === companyId);
        }

        if (normalized.includes('id = any')) {
          const candidateIds = params.find((value) => Array.isArray(value));
          rows = rows.filter((professional) => candidateIds.includes(professional.id));
        }

        return {
          rowCount: rows.length,
          rows: rows
            .slice()
            .sort((a, b) => String(a.name).localeCompare(String(b.name)))
            .map((professional) => ({ id: professional.id, name: professional.name })),
        };
      }

      if (normalized.includes('select name, active from professionals where id = $1')) {
        const professional = state.professionals.find((item) => item.id === params[0]);
        return {
          rowCount: professional ? 1 : 0,
          rows: professional ? [{ name: professional.name, active: professional.active !== false }] : [],
        };
      }

      if (normalized.includes('select id, name, phone, whatsapp_number, notify_new_appointments from professionals where id = $1')) {
        const professional = state.professionals.find((item) => item.id === params[0]);
        return {
          rowCount: professional ? 1 : 0,
          rows: professional ? [{
            id: professional.id,
            name: professional.name,
            phone: professional.phone || null,
            whatsapp_number: professional.whatsapp_number || null,
            notify_new_appointments: false,
          }] : [],
        };
      }

      if (normalized.includes('from appointments') && normalized.includes('appointment_date = $1') && normalized.includes('status = any($2)')) {
        const date = params[0];
        const statuses = params[1];
        const rows = state.appointments.filter((appointment) =>
          appointment.appointment_date === date &&
          statuses.includes(appointment.status)
        );

        if (normalized.includes('group by a.professional_id, a.status')) {
          const grouped = new Map();
          for (const appointment of rows) {
            const professional = state.professionals.find((item) => item.id === appointment.professional_id);
            if (!professional || professional.active === false) continue;

            const key = `${appointment.professional_id}:${appointment.status}`;
            grouped.set(key, (grouped.get(key) || 0) + 1);
          }

          return {
            rowCount: grouped.size,
            rows: Array.from(grouped.entries()).map(([key, count]) => {
              const [professional_id, status] = key.split(':');
              return { professional_id, status, count };
            }),
          };
        }

        return {
          rowCount: rows.length,
          rows: rows.map((appointment) => ({
            professional_id: appointment.professional_id,
            appointment_time: appointment.appointment_time,
            end_time: appointment.end_time,
            status: appointment.status,
          })),
        };
      }

      if (normalized.includes('insert into appointment_notifications')) {
        return { rowCount: 1, rows: [{ id: crypto.randomUUID() }] };
      }

      if (normalized.includes('update appointment_notifications')) {
        return { rowCount: 1, rows: [] };
      }

      if (normalized.includes('from blocked_slots')) {
        const date = params[0];
        const rows = state.blockedSlots.filter((block) => block.appointment_date === date && block.active !== false);
        return { rowCount: rows.length, rows };
      }

      if (normalized.includes('select current_round from tanto_faz_meta where id = 1')) {
        return { rowCount: 1, rows: [{ current_round: state.currentRound }] };
      }

      if (normalized.includes('select professional_id from tanto_faz_assignments where round = $1')) {
        const round = Number(params[0]);
        const rows = state.assignments.filter((assignment) => assignment.round === round);
        const filtered = normalized.includes('company_id is null')
          ? rows.filter((assignment) => assignment.company_id == null)
          : rows.filter((assignment) => assignment.company_id === params[1]);
        return { rowCount: filtered.length, rows: filtered.map((assignment) => ({ professional_id: assignment.professional_id })) };
      }

      if (normalized.includes('update tanto_faz_meta set current_round = $1 where id = 1')) {
        state.currentRound = Number(params[0]);
        return { rowCount: 1, rows: [] };
      }

      if (normalized.includes('insert into tanto_faz_assignments')) {
        state.assignments.push({
          round: Number(params[0]),
          professional_id: params[1],
          company_id: params[2] || null,
        });
        return { rowCount: 1, rows: [] };
      }

      if (normalized.includes('insert into appointments (')) {
        let appointment;

        if (normalized.includes('status, arrived_at, professional_preference')) {
          appointment = {
            id: crypto.randomUUID(),
            phone_id: params[0],
            customer_name: params[1],
            customer_phone: params[2],
            customer_email: params[3],
            service_id: params[4],
            service_name: params[5],
            professional_id: params[6],
            professional_name: params[7],
            appointment_date: params[8],
            appointment_time: params[9],
            end_time: params[10],
            duration_min: params[11],
            source: params[12],
            origin: params[13],
            notes: JSON.parse(params[14] || '{}'),
            price: params[15],
            items: JSON.parse(params[16] || '[]'),
            total_price: params[17],
            status: params[18],
            arrived_at: params[19],
            professional_preference: params[20],
          };
        } else {
          appointment = {
            id: crypto.randomUUID(),
            phone_id: params[0],
            customer_name: params[1],
            customer_phone: params[2],
            customer_email: params[3],
            service_id: params[4],
            service_name: params[5],
            professional_id: params[6],
            professional_name: params[7],
            appointment_date: params[8],
            appointment_time: params[9],
            end_time: params[10],
            duration_min: params[11],
            source: params[12],
            notes: JSON.parse(params[13] || '{}'),
            price: params[14],
            items: JSON.parse(params[15] || '[]'),
            total_price: params[16],
            origin: params[17],
            professional_preference: params[18],
            status: 'scheduled',
          };
        }

        state.appointments.push(appointment);
        return { rowCount: 1, rows: [appointment] };
      }

      if (normalized.includes('select * from appointments where id = $1')) {
        const appointment = state.appointments.find((item) => item.id === params[0]);
        return { rowCount: appointment ? 1 : 0, rows: appointment ? [appointment] : [] };
      }

      throw new Error(`Unexpected query: ${sql}`);
    },
    async connect() {
      return {
        query: pool.query.bind(pool),
        release() {},
      };
    },
  };

  return pool;
}

async function withServer(fn) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function buildAuthHeader() {
  const token = jwt.sign({ id: 'req-1', role: 'superadmin', name: 'Admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { Authorization: `Bearer ${token}` };
}

test('walk-in explicit professional succeeds outside formal grade when there is no real conflict', async () => {
  const pool = createFakePool({
    services: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Corte', price: 60, duration_min: 30 }],
    professionals: [{ id: 'davi', name: 'Davi', active: true, working_hours: { sab: [] } }],
  });
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/attendance-queue/walk-in`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        customer_name: 'Aka',
        customer_phone: '41997689797',
        service_id: '11111111-1111-4111-8111-111111111111',
        professional_id: 'davi',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 201);
    assert.equal(payload.professional_id, 'davi');
    assert.equal(payload.source, 'walk_in');
    assert.equal(payload.origin, 'walk_in');
    assert.equal(payload.status, 'waiting');
  });
});

test('walk-in explicit professional fails only when there is a real interval conflict', async () => {
  const pool = createFakePool({
    services: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Corte', price: 60, duration_min: 30 }],
    professionals: [{ id: 'davi', name: 'Davi', active: true }],
    appointments: [{
      professional_id: 'davi',
      appointment_date: '2026-07-01',
      appointment_time: '09:00:00',
      end_time: '09:30:00',
      status: 'waiting',
    }],
  });
  setPoolForTesting(pool);

  const originalDate = Date;
  const frozenNow = new originalDate('2026-07-01T09:10:00');
  global.Date = class extends originalDate {
    constructor(...args) {
      return args.length === 0 ? new originalDate(frozenNow) : new originalDate(...args);
    }
    static now() {
      return frozenNow.getTime();
    }
  };

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/attendance-queue/walk-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeader(),
        },
        body: JSON.stringify({
          customer_name: 'Aka',
          service_id: '11111111-1111-4111-8111-111111111111',
          professional_id: 'davi',
        }),
      });

      const payload = await response.json();
      assert.equal(response.status, 400);
      assert.equal(payload.error, 'Professional unavailable for walk-in at this time');
    });
  } finally {
    global.Date = originalDate;
  }
});

test('walk-in tanto faz chooses an active professional without conflict and keeps fair queue selection', async () => {
  const pool = createFakePool({
    services: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Corte', price: 60, duration_min: 30 }],
    professionals: [
      { id: 'davi', name: 'Davi', active: true, working_hours: { sab: [] } },
      { id: 'luciano', name: 'Luciano', active: true, working_hours: { sab: [] } },
    ],
    appointments: [{
      professional_id: 'davi',
      appointment_date: '2026-07-01',
      appointment_time: '09:00:00',
      end_time: '09:30:00',
      status: 'calling',
    }],
  });
  setPoolForTesting(pool);

  const originalDate = Date;
  const frozenNow = new originalDate('2026-07-01T09:00:00');
  global.Date = class extends originalDate {
    constructor(...args) {
      return args.length === 0 ? new originalDate(frozenNow) : new originalDate(...args);
    }
    static now() {
      return frozenNow.getTime();
    }
  };

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/attendance-queue/walk-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeader(),
        },
        body: JSON.stringify({
          customer_name: 'Balcao',
          service_id: '11111111-1111-4111-8111-111111111111',
          professional_id: 'any',
        }),
      });

      const payload = await response.json();
      assert.equal(response.status, 201);
      assert.equal(payload.professional_id, 'luciano');
      assert.equal(payload.professional_preference, 'any');
      assert.equal(payload.source, 'walk_in');
    });
  } finally {
    global.Date = originalDate;
  }
});

test('normal appointment endpoint still uses formal availability validation', async () => {
  const pool = createFakePool({
    settings: {
      business_hours: { intervalos: { qua: [] } },
      booking_rules: { slot_interval_min: 30 },
    },
    professionals: [{ id: 'davi', name: 'Davi', active: true, working_hours: { qua: [] } }],
  });
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        phone_id: '5511999999999@c.us',
        customer_name: 'Cliente',
        service_id: 'svc-1',
        service_name: 'Corte',
        professional_id: 'davi',
        professional_name: 'Davi',
        appointment_date: '2026-07-01',
        appointment_time: '09:00:00',
        end_time: '09:30:00',
        duration_min: 30,
        source: 'web',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.error, 'Professional unavailable for the requested date/time');
  });
});
