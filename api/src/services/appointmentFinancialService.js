const { calculateAppointmentFinancials } = require('./financialCalculator');

const normalizeAppointmentItemPayload = (rawPayload, appointmentId, professionalId) => {
  const raw = rawPayload || {};
  const hasExplicitType = raw.item_type !== undefined && raw.item_type !== null;
  const itemType = hasExplicitType ? String(raw.item_type).trim() : 'product';

  const itemId = raw.item_id !== undefined && raw.item_id !== null ? String(raw.item_id).trim() : null;
  const description = raw.description !== undefined && raw.description !== null
    ? String(raw.description)
    : raw.name !== undefined && raw.name !== null
      ? String(raw.name)
      : '';

  const quantity = itemType === 'discount' ? 1 : (raw.quantity === undefined || raw.quantity === null ? 1 : Number(raw.quantity));
  const unit_price = raw.unit_price === undefined || raw.unit_price === null
    ? Number(raw.price ?? 0)
    : Number(raw.unit_price);

  const commission_percent = itemType === 'discount'
    ? 0
    : raw.commission_percent !== undefined && raw.commission_percent !== null
      ? Number(raw.commission_percent)
      : undefined;

  return {
    item_type: itemType,
    item_id: itemId,
    description: String(description).trim(),
    quantity,
    unit_price,
    commission_percent,
    professional_id: professionalId ? String(professionalId).trim() : null,
    appointment_id: appointmentId ? String(appointmentId).trim() : null,
  };
};

const getProfessionalFinancialConfig = async (client, professionalId) => {
  if (!professionalId) return {};
  const result = await client.query(
    'SELECT default_service_commission_percent, default_product_commission_percent FROM professionals WHERE id = $1',
    [professionalId]
  );
  if (result.rowCount === 0) return {};
  return result.rows[0];
};

const getCatalogCommission = async (client, itemType, itemId) => {
  if (!itemType || !itemId) return undefined;

  if (itemType === 'service') {
    const result = await client.query('SELECT commission_percent FROM services WHERE id = $1', [itemId]);
    return result.rowCount > 0 ? result.rows[0].commission_percent : undefined;
  }

  if (itemType === 'product') {
    const result = await client.query('SELECT commission_percent FROM products WHERE id = $1', [itemId]);
    return result.rowCount > 0 ? result.rows[0].commission_percent : undefined;
  }

  return undefined;
};

const buildAppointmentFinancialItems = async (client, appointment, newRawItems = [], globalConfig = {}) => {
  const professionalConfig = await getProfessionalFinancialConfig(client, appointment.professional_id);
  const rawItems = [];

  if (appointment.service_id || appointment.price !== undefined) {
    rawItems.push({
      item_type: 'service',
      item_id: appointment.service_id || null,
      description: appointment.service_name || '',
      quantity: 1,
      unit_price: Number(appointment.price || 0),
      professional_id: appointment.professional_id || null,
      appointment_id: appointment.id,
    });
  }

  if (Array.isArray(appointment.items)) {
    for (const rawItem of appointment.items) {
      rawItems.push(normalizeAppointmentItemPayload(rawItem, appointment.id, appointment.professional_id));
    }
  }

  for (const rawItem of newRawItems) {
    rawItems.push(normalizeAppointmentItemPayload(rawItem, appointment.id, appointment.professional_id));
  }

  for (const item of rawItems) {
    if ((item.item_type === 'service' || item.item_type === 'product') && item.item_id && item.commission_percent === undefined) {
      const commission = await getCatalogCommission(client, item.item_type, item.item_id);
      if (commission !== undefined && commission !== null) {
        item.commission_percent = commission;
      }
    }
  }

  return calculateAppointmentFinancials(rawItems, professionalConfig, globalConfig);
};

module.exports = {
  normalizeAppointmentItemPayload,
  getProfessionalFinancialConfig,
  getCatalogCommission,
  buildAppointmentFinancialItems,
};
