const ACTIVE_BOOKING_STATUSES = ['scheduled', 'confirmed', 'waiting', 'calling', 'in_progress'];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function normalizeDateOnly(value) {
  if (!value) return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function getWeekdayKeyFromDateOnly(value) {
  const normalized = normalizeDateOnly(value);
  if (!normalized) return null;

  const [year, month, day] = normalized.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][utcDate.getUTCDay()];
}

function addMinutesToTime(time, minutesToAdd) {
  const [hours, minutes] = String(time).slice(0, 5).split(':').map(Number);
  const total = hours * 60 + minutes + minutesToAdd;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function timeToMinutes(time) {
  const [hours, minutes] = String(time).slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  return `${pad2(Math.floor(totalMinutes / 60))}:${pad2(totalMinutes % 60)}`;
}

function overlaps(startA, endA, startB, endB) {
  return timeToMinutes(startA) < timeToMinutes(endB) &&
    timeToMinutes(endA) > timeToMinutes(startB);
}

function generateSlotsForRange(start, end, intervalMin, durationMin) {
  const slots = [];
  let cursor = start;

  while (timeToMinutes(addMinutesToTime(cursor, durationMin)) <= timeToMinutes(end)) {
    slots.push({
      start: cursor,
      end: addMinutesToTime(cursor, durationMin),
    });
    cursor = addMinutesToTime(cursor, intervalMin);
  }

  return slots;
}

function intersectDayHours(baseHours = [], specificHours = []) {
  if (!Array.isArray(baseHours) || baseHours.length === 0) return [];
  if (!Array.isArray(specificHours)) return [];

  const intersections = [];
  for (const baseRange of baseHours) {
    const [baseStart, baseEnd] = String(baseRange || '').split('-');
    if (!baseStart || !baseEnd) continue;

    for (const specificRange of specificHours) {
      const [specificStart, specificEnd] = String(specificRange || '').split('-');
      if (!specificStart || !specificEnd) continue;

      const startMin = Math.max(timeToMinutes(baseStart), timeToMinutes(specificStart));
      const endMin = Math.min(timeToMinutes(baseEnd), timeToMinutes(specificEnd));
      if (startMin >= endMin) continue;

      intersections.push(`${minutesToTime(startMin)}-${minutesToTime(endMin)}`);
    }
  }

  return intersections;
}

function hasExplicitWorkingHoursForDay(professional, weekday) {
  return Boolean(
    professional &&
    professional.working_hours &&
    Object.prototype.hasOwnProperty.call(professional.working_hours, weekday)
  );
}

function getProfessionalDayHours(professional, weekday, globalDayHours = []) {
  if (hasExplicitWorkingHoursForDay(professional, weekday)) {
    const configuredHours = professional.working_hours?.[weekday];
    return Array.isArray(configuredHours) ? configuredHours : [];
  }

  return Array.isArray(globalDayHours) ? globalDayHours : [];
}

async function getCompanyAvailabilityConfig(client) {
  const result = await client.query(
    `SELECT key, value
     FROM settings
     WHERE category = 'company'
       AND key IN ('business_hours', 'booking_rules')`
  );

  const byKey = Object.fromEntries(result.rows.map((row) => [row.key, row.value || {}]));
  return {
    businessHours: byKey.business_hours?.intervalos || {},
    bookingRules: byKey.booking_rules || {},
  };
}

async function getActiveProfessionalsForAvailability(client, { companyId = null, professionalId = null, candidateIds = null } = {}) {
  const params = [];
  const where = ['active = true'];

  if (companyId) {
    params.push(companyId);
    where.push(`company_id = $${params.length}`);
  }

  if (professionalId) {
    params.push(professionalId);
    where.push(`id = $${params.length}`);
  }

  if (Array.isArray(candidateIds)) {
    if (candidateIds.length === 0) return [];
    params.push(candidateIds);
    where.push(`id = ANY($${params.length})`);
  }

  const result = await client.query(
    `SELECT id, name, working_hours, company_id
     FROM professionals
     WHERE ${where.join(' AND ')}
     ORDER BY name ASC`,
    params
  );

  return result.rows;
}

async function getAvailabilityForAppointmentDate(client, {
  appointmentDate,
  durationMin,
  companyId = null,
  professionalId = null,
  candidateIds = null,
}) {
  const dateStr = normalizeDateOnly(appointmentDate);
  if (!dateStr || !Number.isFinite(Number(durationMin))) return [];

  const { businessHours, bookingRules } = await getCompanyAvailabilityConfig(client);
  const weekday = getWeekdayKeyFromDateOnly(dateStr);
  const globalDayHours = businessHours?.[weekday] || [];
  const intervalMin = Number(bookingRules.slot_interval_min) || 30;
  const professionals = await getActiveProfessionalsForAvailability(client, { companyId, professionalId, candidateIds });

  if (!professionals.length) return [];

  const [appointmentsRes, blockedRes] = await Promise.all([
    client.query(
      `SELECT professional_id, appointment_time, end_time
       FROM appointments
       WHERE appointment_date = $1
         AND status = ANY($2)`,
      [dateStr, ACTIVE_BOOKING_STATUSES]
    ),
    client.query(
      `SELECT professional_id, start_time, end_time
       FROM blocked_slots
       WHERE appointment_date = $1
         AND active = true`,
      [dateStr]
    ),
  ]);

  const appointments = appointmentsRes.rows;
  const blockedSlots = blockedRes.rows;
  const slots = [];

  for (const professional of professionals) {
    if (globalDayHours.length === 0) continue;

    const professionalDayHours = getProfessionalDayHours(professional, weekday, globalDayHours);
    const hasExplicitDayConfig = hasExplicitWorkingHoursForDay(professional, weekday);
    const dayHours = hasExplicitDayConfig
      ? intersectDayHours(globalDayHours, professionalDayHours)
      : globalDayHours;
    if (dayHours.length === 0) continue;

    for (const range of dayHours) {
      const [start, end] = String(range || '').split('-');
      if (!start || !end) continue;

      const generated = generateSlotsForRange(start, end, intervalMin, Number(durationMin));
      for (const slot of generated) {
        const hasAppointmentConflict = appointments.some((appointment) => {
          if (appointment.professional_id !== professional.id) return false;
          return overlaps(slot.start, slot.end, appointment.appointment_time, appointment.end_time);
        });
        if (hasAppointmentConflict) continue;

        const hasBlockConflict = blockedSlots.some((block) => {
          if (block.professional_id && block.professional_id !== professional.id) return false;
          return overlaps(slot.start, slot.end, block.start_time, block.end_time);
        });
        if (hasBlockConflict) continue;

        slots.push({
          date: dateStr,
          start: slot.start,
          end: slot.end,
          professionalId: professional.id,
          professionalName: professional.name,
        });
      }
    }
  }

  return slots.sort((a, b) => {
    if (a.start !== b.start) return a.start.localeCompare(b.start);
    return String(a.professionalName || '').localeCompare(String(b.professionalName || ''));
  });
}

async function getAvailableProfessionalsForSlot(client, {
  appointmentDate,
  appointmentTime,
  durationMin,
  companyId = null,
  candidateIds = null,
}) {
  const slots = await getAvailabilityForAppointmentDate(client, {
    appointmentDate,
    durationMin,
    companyId,
    candidateIds,
  });

  const seen = new Map();
  for (const slot of slots) {
    if (slot.start !== String(appointmentTime).slice(0, 5)) continue;
    if (!seen.has(slot.professionalId)) {
      seen.set(slot.professionalId, { id: slot.professionalId, name: slot.professionalName });
    }
  }

  return Array.from(seen.values());
}

async function isSpecificProfessionalAvailableForSlot(client, {
  appointmentDate,
  appointmentTime,
  durationMin,
  professionalId,
  companyId = null,
}) {
  const slots = await getAvailabilityForAppointmentDate(client, {
    appointmentDate,
    durationMin,
    companyId,
    professionalId,
  });

  return slots.some((slot) => slot.start === String(appointmentTime).slice(0, 5));
}

async function getProfessionalsWithoutAppointmentConflictForInterval(client, {
  appointmentDate,
  appointmentTime,
  endTime,
  companyId = null,
  professionalId = null,
  candidateIds = null,
  blockingStatuses = ACTIVE_BOOKING_STATUSES,
}) {
  const dateStr = normalizeDateOnly(appointmentDate);
  const startTime = String(appointmentTime || '').slice(0, 5);
  const finishTime = String(endTime || '').slice(0, 5);

  if (!dateStr || !startTime || !finishTime) return [];

  const professionals = await getActiveProfessionalsForAvailability(client, {
    companyId,
    professionalId,
    candidateIds,
  });

  if (!professionals.length) return [];

  const appointmentsRes = await client.query(
    `SELECT professional_id, appointment_time, end_time
     FROM appointments
     WHERE appointment_date = $1
       AND status = ANY($2)`,
    [dateStr, blockingStatuses]
  );

  return professionals
    .filter((professional) => !appointmentsRes.rows.some((appointment) => {
      if (appointment.professional_id !== professional.id) return false;
      return overlaps(startTime, finishTime, appointment.appointment_time, appointment.end_time);
    }))
    .map((professional) => ({
      id: professional.id,
      name: professional.name,
      working_hours: professional.working_hours,
      company_id: professional.company_id || null,
    }));
}

module.exports = {
  ACTIVE_BOOKING_STATUSES,
  normalizeDateOnly,
  getWeekdayKeyFromDateOnly,
  addMinutesToTime,
  timeToMinutes,
  minutesToTime,
  overlaps,
  generateSlotsForRange,
  intersectDayHours,
  hasExplicitWorkingHoursForDay,
  getProfessionalDayHours,
  getCompanyAvailabilityConfig,
  getActiveProfessionalsForAvailability,
  getAvailabilityForAppointmentDate,
  getAvailableProfessionalsForSlot,
  isSpecificProfessionalAvailableForSlot,
  getProfessionalsWithoutAppointmentConflictForInterval,
};
