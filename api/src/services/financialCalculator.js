const DEFAULT_SERVICE_COMMISSION_PERCENT = 50;
const DEFAULT_PRODUCT_COMMISSION_PERCENT = 10;

const sanitizeDescription = (value) => {
  if (value === undefined || value === null) return '';
  const text = String(value);
  const cleaned = text.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
  return cleaned.replace(/\s+/g, ' ');
};

const toCents = (value) => {
  const numberValue = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(numberValue)) {
    throw new TypeError('Monetary values must be numeric');
  }
  return Math.round(numberValue * 100);
};

const fromCents = (cents) => Number((cents / 100).toFixed(2));

const normalizeCommissionPercent = (value) => {
  if (value === undefined || value === null) return undefined;
  const numberValue = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(numberValue)) {
    throw new TypeError('Commission percent must be numeric');
  }
  if (numberValue < 0 || numberValue > 100) {
    throw new RangeError('Commission percent must be between 0 and 100');
  }
  return numberValue;
};

const resolveCommissionPercent = (item, professionalConfig = {}, globalConfig = {}) => {
  const explicitPercent = normalizeCommissionPercent(item.commission_percent);
  if (explicitPercent !== undefined) {
    return explicitPercent;
  }

  const itemType = item.item_type;
  if (itemType === 'discount') {
    return 0;
  }
  const serviceKeyCandidates = ['default_service_commission_percent', 'service_commission_percent', 'serviceCommissionPercent', 'defaultServiceCommissionPercent'];
  const productKeyCandidates = ['default_product_commission_percent', 'product_commission_percent', 'productCommissionPercent', 'defaultProductCommissionPercent'];

  const getPercentFromConfig = (config, keys) => {
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(config, key)) {
        const value = config[key];
        if (value !== undefined && value !== null) {
          return normalizeCommissionPercent(value);
        }
      }
    }
    return undefined;
  };

  if (itemType === 'service') {
    return getPercentFromConfig(professionalConfig, serviceKeyCandidates) ?? getPercentFromConfig(globalConfig, serviceKeyCandidates) ?? DEFAULT_SERVICE_COMMISSION_PERCENT;
  }

  return getPercentFromConfig(professionalConfig, productKeyCandidates) ?? getPercentFromConfig(globalConfig, productKeyCandidates) ?? DEFAULT_PRODUCT_COMMISSION_PERCENT;
};

const calculateAppointmentFinancials = (appointmentItems, professionalConfig = {}, globalConfig = {}) => {
  if (!Array.isArray(appointmentItems)) {
    throw new TypeError('appointmentItems must be an array');
  }

  const totals = {
    total_gross_amount: 0,
    total_commission_amount: 0,
    total_company_net_amount: 0,
    service_gross_amount: 0,
    product_gross_amount: 0,
    service_commission_amount: 0,
    product_commission_amount: 0,
  };

  const normalizedItems = appointmentItems.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new TypeError(`Appointment item at index ${index} must be an object`);
    }

    const hasExplicitType = item.item_type !== undefined && item.item_type !== null;
    const itemType = hasExplicitType ? String(item.item_type).trim() : 'product';
    if (!['service', 'product', 'discount'].includes(itemType)) {
      throw new RangeError('item_type must be service, product or discount');
    }

    const itemId = item.item_id !== undefined && item.item_id !== null ? String(item.item_id).trim() : null;

    const quantity = item.quantity === undefined || item.quantity === null ? 1 : Number(item.quantity);
    if (itemType === 'discount' && quantity !== 1) {
      throw new RangeError('quantity must be 1 for discounts');
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new RangeError('quantity must be greater than 0');
    }

    const unitPrice = item.unit_price === undefined || item.unit_price === null ? Number(item.price || 0) : Number(item.unit_price);
    if (itemType === 'discount') {
      if (!Number.isFinite(unitPrice) || unitPrice >= 0) {
        throw new RangeError('unit_price must be negative for discounts');
      }
    } else {
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new RangeError('unit_price must be greater than or equal to 0');
      }
    }

    const description = sanitizeDescription(item.description || item.name || '');
    const commissionPercent = resolveCommissionPercent({
      ...item,
      item_type: itemType,
      item_id: itemId,
      description,
      quantity,
      unit_price: unitPrice,
    }, professionalConfig, globalConfig);
    const grossAmountCents = toCents(quantity * unitPrice);
    const commissionBasisPoints = Math.round(commissionPercent * 100);
    const commissionAmountCents = Math.round((grossAmountCents * commissionBasisPoints) / 10000);
    const companyNetAmountCents = itemType === 'discount'
      ? grossAmountCents
      : Math.max(0, grossAmountCents - commissionAmountCents);

    const normalizedItem = {
      item_type: itemType,
      item_id: itemId,
      description,
      quantity,
      unit_price: fromCents(toCents(unitPrice)),
      gross_amount: fromCents(grossAmountCents),
      commission_percent: Number(commissionPercent.toFixed(2)),
      commission_amount: fromCents(commissionAmountCents),
      company_net_amount: fromCents(companyNetAmountCents),
      professional_id: item.professional_id ? String(item.professional_id).trim() : null,
      appointment_id: item.appointment_id ? String(item.appointment_id).trim() : null,
    };

    totals.total_gross_amount += normalizedItem.gross_amount;
    totals.total_commission_amount += normalizedItem.commission_amount;
    totals.total_company_net_amount += normalizedItem.company_net_amount;

    if (itemType === 'service') {
      totals.service_gross_amount += normalizedItem.gross_amount;
      totals.service_commission_amount += normalizedItem.commission_amount;
    } else if (itemType === 'product') {
      totals.product_gross_amount += normalizedItem.gross_amount;
      totals.product_commission_amount += normalizedItem.commission_amount;
    }

    return normalizedItem;
  });

  const round = (value) => Number(value.toFixed(2));

  return {
    items: normalizedItems,
    total_gross_amount: round(totals.total_gross_amount),
    total_commission_amount: round(totals.total_commission_amount),
    total_company_net_amount: round(totals.total_company_net_amount),
    service_gross_amount: round(totals.service_gross_amount),
    product_gross_amount: round(totals.product_gross_amount),
    service_commission_amount: round(totals.service_commission_amount),
    product_commission_amount: round(totals.product_commission_amount),
  };
};

module.exports = {
  calculateAppointmentFinancials,
  sanitizeDescription,
  resolveCommissionPercent,
};
