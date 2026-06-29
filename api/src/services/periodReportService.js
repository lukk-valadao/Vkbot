const { resolveBusinessInfo } = require('./appointmentReceiptService');
const { getFinanceStats } = require('./appointmentFinanceApiService');

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

const cleanText = (value, fallback = '') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const roundMoney = (value) => Number(toNumber(value).toFixed(2));

const normalizeCompany = (company) => ({
  name: cleanText(company?.name, 'Barbearia'),
  phone: cleanText(company?.phone),
  address: cleanText(company?.address),
  instagram: cleanText(company?.instagram),
});

const normalizeProfessionals = (rows) => {
  if (!Array.isArray(rows)) return [];

  return rows.map((row) => ({
    professional_id: cleanText(row.professional_id),
    professional_name: cleanText(row.professional_name, 'Desconhecido'),
    total_atendimentos: toNumber(row.total_atendimentos),
    services_sold: toNumber(row.services_sold),
    products_sold: toNumber(row.products_sold),
    faturamento_bruto: roundMoney(row.faturamento_bruto),
    comissao_total_pagar: roundMoney(row.comissao_total_pagar),
    receita_liquida_empresa: roundMoney(row.receita_liquida_empresa),
    ticket_medio: roundMoney(row.ticket_medio),
  }));
};

const normalizeItemTypes = (rows) => {
  if (!Array.isArray(rows)) return [];

  return rows.map((row) => ({
    item_type: cleanText(row.item_type, 'service'),
    gross_amount: roundMoney(row.gross_amount),
    commission_amount: roundMoney(row.commission_amount),
    company_net_amount: roundMoney(row.company_net_amount),
    quantity_sold: toNumber(row.quantity_sold),
  }));
};

const buildPeriodReport = async (pool, {
  startDate,
  endDate,
  timezone = DEFAULT_TIMEZONE,
  issuedAt = new Date().toISOString(),
} = {}) => {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('A database pool with query(text, params) is required');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || ''))) {
    throw new Error('startDate is required in YYYY-MM-DD format');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(endDate || ''))) {
    throw new Error('endDate is required in YYYY-MM-DD format');
  }

  const [company, stats] = await Promise.all([
    resolveBusinessInfo(pool),
    getFinanceStats(pool, { startDate, endDate }),
  ]);

  const summary = stats.summary || {};

  return {
    period: {
      startDate,
      endDate,
    },
    timezone,
    issued_at: issuedAt,
    company: normalizeCompany(company),
    summary: {
      total_atendimentos: toNumber(summary.total_atendimentos),
      faturamento_bruto: roundMoney(summary.faturamento_bruto),
      comissao_total_pagar: roundMoney(summary.comissao_total_pagar),
      receita_liquida_empresa: roundMoney(summary.receita_liquida_empresa),
      ticket_medio: roundMoney(summary.ticket_medio),
      vendas_servicos: roundMoney(summary.vendas_servicos),
      vendas_produtos: roundMoney(summary.vendas_produtos),
    },
    professionals: normalizeProfessionals(stats.by_professional),
    item_types: normalizeItemTypes(stats.commission_by_item_type),
    metadata: {
      source: '/api/finance/stats',
      rule_note: 'Dados seguem a mesma regra de /api/finance/stats, considerando agendamentos com status confirmed e completed.',
    },
  };
};

module.exports = {
  buildPeriodReport,
  DEFAULT_TIMEZONE,
};
