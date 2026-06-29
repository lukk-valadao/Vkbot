const nodemailer = require('nodemailer');

const DEFAULT_FROM_FALLBACK = 'reports@localhost';

const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
};

const cleanText = (value) => String(value ?? '').trim();

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  const normalized = cleanText(value).toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

const normalizeRecipientList = (value) => {
  if (Array.isArray(value)) {
    return value.map((entry) => cleanText(entry)).filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map((entry) => cleanText(entry))
      .filter(Boolean);
  }

  return [];
};

const resolvePeriodReportRecipients = (payloadRecipients, env = process.env) => {
  const recipients = normalizeRecipientList(payloadRecipients);
  if (recipients.length > 0) return recipients;
  return normalizeRecipientList(env.DAILY_REPORT_EMAIL_TO);
};

const assertSmtpConfig = (env = process.env) => {
  const missing = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'].filter((key) => !cleanText(env[key]));
  if (missing.length > 0) {
    const error = new Error(`SMTP configuration is incomplete: missing ${missing.join(', ')}`);
    error.code = 'SMTP_NOT_CONFIGURED';
    throw error;
  }
};

const buildPeriodReportEmailPayload = ({ report, startDate, endDate, recipients, pdfBuffer, env = process.env }) => {
  if (!report || typeof report !== 'object') {
    throw new TypeError('report is required');
  }
  if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
    throw new TypeError('pdfBuffer must be a non-empty Buffer');
  }

  const companyName = cleanText(report.company?.name) || 'Barbearia';
  const fileName = `period-report-${startDate}-to-${endDate}.pdf`;
  const summary = report.summary || {};

  return {
    from: cleanText(env.SMTP_FROM) || `"WhataBotz Reports" <${cleanText(env.SMTP_USER) || DEFAULT_FROM_FALLBACK}>`,
    to: recipients.join(', '),
    subject: `Relatório por período - ${companyName} - ${startDate} a ${endDate}`,
    text: [
      'Olá,',
      '',
      `Segue em anexo o relatório por período da barbearia referente a ${startDate} até ${endDate}.`,
      '',
      'Resumo financeiro:',
      `- Faturamento bruto: ${formatCurrency(summary.faturamento_bruto)}`,
      `- Comissões: ${formatCurrency(summary.comissao_total_pagar)}`,
      `- Líquido estimado: ${formatCurrency(summary.receita_liquida_empresa)}`,
      `- Ticket médio: ${formatCurrency(summary.ticket_medio)}`,
      `- Total de atendimentos: ${Number(summary.total_atendimentos) || 0}`,
      '',
      cleanText(report.metadata?.rule_note, 'Dados seguem a mesma regra de /api/finance/stats.'),
      '',
      'Atenciosamente,',
      'Equipe WhataBotz',
    ].join('\n'),
    attachments: [
      {
        filename: fileName,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  };
};

const sendPeriodReportEmail = async ({
  report,
  startDate,
  endDate,
  to,
  pdfBuffer,
  env = process.env,
  createTransport = nodemailer.createTransport,
}) => {
  const recipients = resolvePeriodReportRecipients(to, env);
  if (recipients.length === 0) {
    const error = new Error('At least one period report recipient is required');
    error.code = 'PERIOD_REPORT_RECIPIENTS_REQUIRED';
    throw error;
  }

  assertSmtpConfig(env);

  const transporter = createTransport({
    host: env.SMTP_HOST,
    port: parseInt(env.SMTP_PORT, 10),
    secure: cleanText(env.SMTP_SECURE) ? parseBoolean(env.SMTP_SECURE) : cleanText(env.SMTP_PORT) === '465',
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  const message = buildPeriodReportEmailPayload({
    report,
    startDate,
    endDate,
    recipients,
    pdfBuffer,
    env,
  });

  await transporter.sendMail(message);

  return {
    success: true,
    recipients,
    subject: message.subject,
    attachment: message.attachments[0]?.filename || `period-report-${startDate}-to-${endDate}.pdf`,
  };
};

module.exports = {
  buildPeriodReportEmailPayload,
  resolvePeriodReportRecipients,
  sendPeriodReportEmail,
};
