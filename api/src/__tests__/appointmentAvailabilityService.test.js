const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getWeekdayKeyFromDateOnly,
  getProfessionalDayHours,
  intersectDayHours,
  getAvailableProfessionalsForSlot,
  isSpecificProfessionalAvailableForSlot,
} = require('../services/appointmentAvailabilityService');

function createFakeClient({
  settings = {},
  professionals = [],
  appointments = [],
  blockedSlots = [],
} = {}) {
  return {
    async query(text, params) {
      const sql = String(text || '').toLowerCase();

      if (sql.includes('from settings') && sql.includes("category = 'company'")) {
        return {
          rowCount: Object.keys(settings).length,
          rows: Object.entries(settings).map(([key, value]) => ({ key, value })),
        };
      }

      if (sql.includes('from professionals')) {
        let rows = professionals.filter((professional) => professional.active !== false);

        if (sql.includes('company_id =')) {
          const companyId = params[0];
          rows = rows.filter((professional) => professional.company_id === companyId);
        }

        if (sql.includes('id = any')) {
          const candidateIds = params.find((value) => Array.isArray(value));
          rows = rows.filter((professional) => candidateIds.includes(professional.id));
        }

        if (sql.includes('id = $')) {
          const explicitId = params.find((value) => typeof value === 'string' && value !== 'company-1');
          if (explicitId) {
            rows = rows.filter((professional) => professional.id === explicitId);
          }
        }

        return {
          rowCount: rows.length,
          rows: rows.map((professional) => ({
            id: professional.id,
            name: professional.name,
            working_hours: professional.working_hours,
            company_id: professional.company_id || null,
          })),
        };
      }

      if (sql.includes('from appointments')) {
        const date = params[0];
        const statuses = params[1];
        const rows = appointments.filter((appointment) =>
          appointment.appointment_date === date &&
          statuses.includes(appointment.status)
        );
        return { rowCount: rows.length, rows };
      }

      if (sql.includes('from blocked_slots')) {
        const date = params[0];
        const rows = blockedSlots.filter((block) => block.appointment_date === date && block.active !== false);
        return { rowCount: rows.length, rows };
      }

      return { rowCount: 0, rows: [] };
    }
  };
}

test('getWeekdayKeyFromDateOnly keeps saturday stable for date-only values', () => {
  assert.equal(getWeekdayKeyFromDateOnly('2026-06-27'), 'sab');
});

test('getProfessionalDayHours treats explicit empty saturday schedule as day off', () => {
  const hours = getProfessionalDayHours(
    { working_hours: { sab: [] } },
    'sab',
    ['08:00-18:00']
  );

  assert.deepEqual(hours, []);
});

test('intersectDayHours keeps only the overlap between company and professional ranges', () => {
  assert.deepEqual(
    intersectDayHours(['09:00-19:00'], ['13:30-19:00']),
    ['13:30-19:00']
  );
});

test('tanto faz does not consider professionals closed on saturday for the requested slot', async () => {
  const client = createFakeClient({
    settings: {
      business_hours: { intervalos: { sab: ['08:00-18:00'] } },
      booking_rules: { slot_interval_min: 30 },
    },
    professionals: [
      { id: 'davi', name: 'Davi', active: true, company_id: 'company-1', working_hours: { sab: [] } },
      { id: 'luciano', name: 'Luciano', active: true, company_id: 'company-1', working_hours: { sab: ['09:00-12:00', '13:00-19:00'] } },
    ],
  });

  const available = await getAvailableProfessionalsForSlot(client, {
    appointmentDate: '2026-06-27',
    appointmentTime: '09:00:00',
    durationMin: 30,
    companyId: 'company-1',
  });

  assert.deepEqual(available, [{ id: 'luciano', name: 'Luciano' }]);
});

test('explicit professional closed on saturday is unavailable for the requested slot', async () => {
  const client = createFakeClient({
    settings: {
      business_hours: { intervalos: { sab: ['08:00-18:00'] } },
      booking_rules: { slot_interval_min: 30 },
    },
    professionals: [
      { id: 'davi', name: 'Davi', active: true, company_id: 'company-1', working_hours: { sab: [] } },
    ],
  });

  const available = await isSpecificProfessionalAvailableForSlot(client, {
    appointmentDate: '2026-06-27',
    appointmentTime: '09:00:00',
    durationMin: 30,
    professionalId: 'davi',
    companyId: 'company-1',
  });

  assert.equal(available, false);
});

test('explicit professional outside partial weekday schedule is unavailable before 13:30', async () => {
  const client = createFakeClient({
    settings: {
      business_hours: { intervalos: { ter: ['09:00-19:00'] } },
      booking_rules: { slot_interval_min: 30 },
    },
    professionals: [
      { id: 'davi', name: 'Davi', active: true, company_id: 'company-1', working_hours: { ter: ['13:30-19:00'] } },
    ],
  });

  const unavailableEarly = await isSpecificProfessionalAvailableForSlot(client, {
    appointmentDate: '2026-06-30',
    appointmentTime: '09:00:00',
    durationMin: 30,
    professionalId: 'davi',
    companyId: 'company-1',
  });

  const availableAtStart = await isSpecificProfessionalAvailableForSlot(client, {
    appointmentDate: '2026-06-30',
    appointmentTime: '13:30:00',
    durationMin: 30,
    professionalId: 'davi',
    companyId: 'company-1',
  });

  assert.equal(unavailableEarly, false);
  assert.equal(availableAtStart, true);
});
