function normalizePhoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function formatAppointmentDate(value) {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatAppointmentTime(value) {
  if (!value) return '-';
  return String(value).slice(0, 5);
}

function buildNewAppointmentMessage(appointment) {
  return [
    '💈 Novo agendamento confirmado!',
    '',
    `Cliente: ${appointment.customer_name || '-'}`,
    `Serviço: ${appointment.service_name || '-'}`,
    `Data: ${formatAppointmentDate(appointment.appointment_date)}`,
    `Hora: ${formatAppointmentTime(appointment.appointment_time)}`,
    `Valor: R$ ${Number(appointment.price || 0).toFixed(2)}`,
    '',
    `Origem: ${appointment.source || appointment.origin || '-'}`,
    `Preferência: ${appointment.professional_preference || (appointment.professional_id ? 'explicit' : 'any')}`,
    '',
    'Digite /pro para ver sua agenda.',
  ].join('\n');
}

function buildRescheduledAppointmentMessage(appointment) {
  return [
    '🔄 Agendamento atualizado!',
    '',
    `Cliente: ${appointment.customer_name || '-'}`,
    `Serviço: ${appointment.service_name || '-'}`,
    `Nova data: ${formatAppointmentDate(appointment.appointment_date)}`,
    `Novo horário: ${formatAppointmentTime(appointment.appointment_time)}`,
    '',
    'Digite /pro para ver sua agenda.',
  ].join('\n');
}

class ProfessionalAppointmentNotificationService {
  constructor({ pool, fetchImpl = global.fetch, env = process.env, logger = console } = {}) {
    this.pool = pool;
    this.fetchImpl = fetchImpl;
    this.env = env;
    this.logger = logger;
  }

  async notifyNewAppointment(appointmentInput) {
    return this.notifyAppointmentEvent(appointmentInput, 'new_appointment');
  }

  async notifyRescheduledAppointment(appointmentInput) {
    return this.notifyAppointmentEvent(appointmentInput, 'rescheduled_appointment');
  }

  async notifyAppointmentEvent(appointmentInput, type = 'new_appointment') {
    const appointment = await this.loadAppointment(appointmentInput);
    if (!appointment?.id || !appointment.professional_id) {
      return { status: 'skipped', reason: 'missing_professional_or_appointment' };
    }

    if (appointment.status === 'cancelled' && type === 'new_appointment') {
      return this.logSkipped(appointment, 'cancelled_appointment');
    }

    const professional = await this.loadProfessional(appointment.professional_id);
    if (!professional) {
      return this.logSkipped(appointment, 'professional_not_found');
    }

    if (professional.notify_new_appointments === false) {
      return this.logSkipped(appointment, 'professional_opted_out', professional);
    }

    const recipientDigits = normalizePhoneDigits(professional.whatsapp_number || professional.phone || '');
    if (!recipientDigits) {
      return this.logSkipped(appointment, 'missing_professional_phone', professional);
    }

    const logRow = await this.createPendingLog(appointment, professional, recipientDigits, type);
    if (!logRow) {
      return { status: 'skipped', reason: 'duplicate_notification', duplicate: true };
    }

    const provider = String(this.env.NOTIFICATION_PROVIDER || 'disabled').toLowerCase();
    const message = type === 'rescheduled_appointment'
      ? buildRescheduledAppointmentMessage(appointment)
      : buildNewAppointmentMessage(appointment);
    const payload = {
      appointment_id: appointment.id,
      professional_id: professional.id,
      professional_name: professional.name,
      recipient: recipientDigits,
      message,
      type,
    };

    try {
      if (provider === 'disabled') {
        await this.markLogAs(logRow.id, 'skipped', { provider, reason: 'provider_disabled', payload });
        return { status: 'skipped', reason: 'provider_disabled' };
      }

      if (provider === 'mock') {
        await this.markLogAs(logRow.id, 'sent', { provider, payload, sentAt: new Date().toISOString() });
        return { status: 'sent', simulated: true };
      }

      if (provider !== 'whatsapp') {
        await this.markLogAs(logRow.id, 'failed', { provider, error: `unsupported_provider:${provider}`, payload });
        return { status: 'failed', reason: 'unsupported_provider' };
      }

      const allowlist = normalizePhoneDigits(this.env.WHATSAPP_ALLOWED_TEST_NUMBER || '');
      if (this.env.NODE_ENV !== 'production' && allowlist && recipientDigits !== allowlist) {
        await this.markLogAs(logRow.id, 'skipped', { provider, reason: 'number_not_allowlisted', payload });
        return { status: 'skipped', reason: 'number_not_allowlisted' };
      }

      await this.sendViaBot(payload);
      await this.markLogAs(logRow.id, 'sent', { provider, payload, sentAt: new Date().toISOString() });
      return { status: 'sent' };
    } catch (error) {
      await this.markLogAs(logRow.id, 'failed', { provider, error: error.message, payload });
      this.logger.error('[NOTIFY] Failed to notify professional:', error.message);
      return { status: 'failed', reason: error.message };
    }
  }

  async loadAppointment(appointmentInput) {
    if (appointmentInput?.id && appointmentInput?.professional_id !== undefined) {
      return appointmentInput;
    }

    if (!appointmentInput?.id) return null;

    const result = await this.pool.query('SELECT * FROM appointments WHERE id = $1', [appointmentInput.id]);
    return result.rows[0] || null;
  }

  async loadProfessional(professionalId) {
    const result = await this.pool.query(
      'SELECT id, name, phone, whatsapp_number, notify_new_appointments FROM professionals WHERE id = $1',
      [professionalId]
    );
    return result.rows[0] || null;
  }

  async createPendingLog(appointment, professional, recipientDigits, type) {
    const payload = JSON.stringify({
      customer_name: appointment.customer_name || null,
      service_name: appointment.service_name || null,
      appointment_date: appointment.appointment_date || null,
      appointment_time: appointment.appointment_time || null,
    });

    const isNewAppointment = type === 'new_appointment';
    const query = isNewAppointment
      ? `INSERT INTO appointment_notifications (
          appointment_id, professional_id, type, channel, recipient, status, payload, created_at
        ) VALUES ($1, $2, $3, 'whatsapp', $4, 'pending', $5, CURRENT_TIMESTAMP)
        ON CONFLICT (appointment_id, professional_id, type) WHERE type = 'new_appointment' DO NOTHING
        RETURNING *`
      : `INSERT INTO appointment_notifications (
          appointment_id, professional_id, type, channel, recipient, status, payload, created_at
        ) VALUES ($1, $2, $3, 'whatsapp', $4, 'pending', $5, CURRENT_TIMESTAMP)
        RETURNING *`;

    const result = await this.pool.query(query, [
      appointment.id,
      professional.id,
      type,
      recipientDigits,
      payload,
    ]);
    return result.rows[0] || null;
  }

  async logSkipped(appointment, reason, professional = null, type = 'new_appointment') {
    await this.pool.query(
      `INSERT INTO appointment_notifications (
        appointment_id, professional_id, type, channel, recipient, status, payload, error_message, created_at
      ) VALUES ($1, $2, $3, 'whatsapp', $4, 'skipped', $5, $6, CURRENT_TIMESTAMP)
      ON CONFLICT (appointment_id, professional_id, type) DO UPDATE SET
        status = EXCLUDED.status,
        payload = EXCLUDED.payload,
        error_message = EXCLUDED.error_message`,
      [
        appointment.id,
        professional?.id || appointment.professional_id || null,
        type,
        normalizePhoneDigits(professional?.whatsapp_number || professional?.phone || ''),
        JSON.stringify({ reason, type }),
        reason,
      ]
    );
    return { status: 'skipped', reason };
  }

  async markLogAs(logId, status, { provider, payload, error, sentAt } = {}) {
    await this.pool.query(
      `UPDATE appointment_notifications
       SET status = $2::varchar,
           payload = COALESCE($3::jsonb, payload),
           error_message = $4::text,
           sent_at = CASE WHEN $2::varchar = 'sent' THEN COALESCE($5::timestamp, CURRENT_TIMESTAMP) ELSE sent_at END
       WHERE id = $1`,
      [logId, status, payload ? JSON.stringify({ provider, ...payload }) : null, error || null, sentAt || null]
    );
  }

  async sendViaBot(payload) {
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('fetch_unavailable');
    }

    const botInternalUrl = this.env.BOT_INTERNAL_URL || 'http://bot:3010/internal/professional-notifications';
    const apiKey = this.env.ADMIN_API_KEY;
    if (!apiKey) {
      throw new Error('missing_admin_api_key');
    }

    const response = await this.fetchImpl(botInternalUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`bot_notification_failed:${response.status}:${body}`);
    }

    return response.json().catch(() => ({}));
  }
}

module.exports = {
  ProfessionalAppointmentNotificationService,
  buildNotificationMessage: buildNewAppointmentMessage,
  buildNewAppointmentMessage,
  buildRescheduledAppointmentMessage,
  normalizePhoneDigits,
};
