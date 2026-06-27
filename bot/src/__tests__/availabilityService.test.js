const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../services/DatabaseService');
const AvailabilityService = require('../services/AvailabilityService');

function buildAvailabilityService() {
  return new AvailabilityService({
    company: {
      booking_rules: {
        slot_interval_min: 30,
        min_notice_hours: 0,
        max_days_ahead: 0,
      },
      business_hours: {
        intervalos: {
          sab: ['08:00-18:00'],
        },
      },
    },
  });
}

test('professional with explicit saturday day off does not receive fallback company slots', async () => {
  const availability = buildAvailabilityService();
  const originalGetProfessionals = db.getProfessionals;
  const originalGetAppointments = db.getAppointmentsByDateRange;
  const originalGetBlockedSlots = db.getBlockedSlotsByDateRange;

  db.getProfessionals = async () => ([
    { id: 'davi', name: 'Davi', working_hours: { sab: [] } },
  ]);
  db.getAppointmentsByDateRange = async () => [];
  db.getBlockedSlotsByDateRange = async () => [];

  try {
    const slots = await availability.getAvailableTimes({
      service: { id: 'svc-1', name: 'Corte', duration_min: 30 },
      date: '2026-06-27',
      professionalId: 'davi',
    });

    assert.deepEqual(slots, []);
  } finally {
    db.getProfessionals = originalGetProfessionals;
    db.getAppointmentsByDateRange = originalGetAppointments;
    db.getBlockedSlotsByDateRange = originalGetBlockedSlots;
  }
});

test('closed professional is excluded from saturday availability and no slot starts before company opening of available professional', async () => {
  const availability = buildAvailabilityService();
  const originalGetProfessionals = db.getProfessionals;
  const originalGetAppointments = db.getAppointmentsByDateRange;
  const originalGetBlockedSlots = db.getBlockedSlotsByDateRange;

  db.getProfessionals = async () => ([
    { id: 'davi', name: 'Davi', working_hours: { sab: [] } },
    { id: 'luciano', name: 'Luciano', working_hours: { sab: ['09:00-12:00', '13:00-19:00'] } },
  ]);
  db.getAppointmentsByDateRange = async () => [];
  db.getBlockedSlotsByDateRange = async () => [];

  try {
    const slots = await availability.getAvailableTimes({
      service: { id: 'svc-1', name: 'Corte', duration_min: 30 },
      date: '2026-06-27',
      professionalId: null,
    });

    assert.equal(slots.some((slot) => slot.professionalId === 'davi'), false);
    assert.equal(slots.some((slot) => slot.start === '08:00'), false);
    assert.equal(slots[0]?.start, '09:00');
    assert.equal(slots.every((slot) => slot.professionalId === 'luciano'), true);
  } finally {
    db.getProfessionals = originalGetProfessionals;
    db.getAppointmentsByDateRange = originalGetAppointments;
    db.getBlockedSlotsByDateRange = originalGetBlockedSlots;
  }
});

test('professional partial weekday hours are intersected with company hours', async () => {
  const availability = new AvailabilityService({
    company: {
      booking_rules: {
        slot_interval_min: 30,
        min_notice_hours: 0,
        max_days_ahead: 0,
      },
      business_hours: {
        intervalos: {
          ter: ['09:00-19:00'],
        },
      },
    },
  });
  const originalGetProfessionals = db.getProfessionals;
  const originalGetAppointments = db.getAppointmentsByDateRange;
  const originalGetBlockedSlots = db.getBlockedSlotsByDateRange;

  db.getProfessionals = async () => ([
    { id: 'davi', name: 'Davi', working_hours: { ter: ['13:30-19:00'] } },
  ]);
  db.getAppointmentsByDateRange = async () => [];
  db.getBlockedSlotsByDateRange = async () => [];

  try {
    const slots = await availability.getAvailableTimes({
      service: { id: 'svc-1', name: 'Corte', duration_min: 30 },
      date: '2026-06-30',
      professionalId: 'davi',
    });

    assert.equal(slots.some((slot) => slot.start === '13:00'), false);
    assert.equal(slots[0]?.start, '13:30');
  } finally {
    db.getProfessionals = originalGetProfessionals;
    db.getAppointmentsByDateRange = originalGetAppointments;
    db.getBlockedSlotsByDateRange = originalGetBlockedSlots;
  }
});

test('available professionals for date exclude staff with explicit saturday day off', async () => {
  const availability = buildAvailabilityService();
  const originalGetProfessionals = db.getProfessionals;
  const originalGetAppointments = db.getAppointmentsByDateRange;
  const originalGetBlockedSlots = db.getBlockedSlotsByDateRange;

  db.getProfessionals = async () => ([
    { id: 'davi', name: 'Davi', working_hours: { sab: [] } },
    { id: 'luciano', name: 'Luciano', working_hours: { sab: ['09:00-12:00'] } },
  ]);
  db.getAppointmentsByDateRange = async () => [];
  db.getBlockedSlotsByDateRange = async () => [];

  try {
    const professionals = await availability.getAvailableProfessionalsForDate({
      service: { id: 'svc-1', name: 'Corte', duration_min: 30 },
      date: '2026-06-27',
    });

    assert.deepEqual(professionals, [{ id: 'luciano', name: 'Luciano' }]);
  } finally {
    db.getProfessionals = originalGetProfessionals;
    db.getAppointmentsByDateRange = originalGetAppointments;
    db.getBlockedSlotsByDateRange = originalGetBlockedSlots;
  }
});
