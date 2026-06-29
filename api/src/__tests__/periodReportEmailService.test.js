const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildPeriodReportEmailPayload,
  resolvePeriodReportRecipients,
  sendPeriodReportEmail,
} = require('../services/periodReportEmailService');

const baseReport = {
  period: { startDate: '2026-06-01', endDate: '2026-06-10' },
  company: { name: 'Barbearia', phone: '', address: '', instagram: '' },
  summary: {
    total_atendimentos: 18,
    faturamento_bruto: 1720,
    comissao_total_pagar: 540,
    receita_liquida_empresa: 1180,
    ticket_medio: 95.56,
  },
  metadata: {
    rule_note: 'Dados seguem a mesma regra de /api/finance/stats, considerando agendamentos com status confirmed e completed.',
  },
};

const smtpEnv = {
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '465',
  SMTP_SECURE: 'true',
  SMTP_USER: 'smtp-user@example.com',
  SMTP_PASS: 'secret',
  SMTP_FROM: '"Reports" <reports@example.com>',
  DAILY_REPORT_EMAIL_TO: 'owner@example.com,manager@example.com',
};

test('resolvePeriodReportRecipients prioritizes payload and falls back to env', () => {
  assert.deepEqual(resolvePeriodReportRecipients(['admin@example.com'], smtpEnv), ['admin@example.com']);
  assert.deepEqual(resolvePeriodReportRecipients(undefined, smtpEnv), ['owner@example.com', 'manager@example.com']);
  assert.deepEqual(resolvePeriodReportRecipients([], { DAILY_REPORT_EMAIL_TO: '' }), []);
});

test('buildPeriodReportEmailPayload builds subject, summary and PDF attachment', () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked period report');
  const payload = buildPeriodReportEmailPayload({
    report: baseReport,
    startDate: '2026-06-01',
    endDate: '2026-06-10',
    recipients: ['admin@example.com'],
    pdfBuffer,
    env: smtpEnv,
  });

  assert.equal(payload.subject, 'Relatório por período - Barbearia - 2026-06-01 a 2026-06-10');
  assert.equal(payload.to, 'admin@example.com');
  assert.equal(payload.attachments[0].filename, 'period-report-2026-06-01-to-2026-06-10.pdf');
  assert.equal(payload.attachments[0].content.slice(0, 4).toString('utf8'), '%PDF');
  assert.match(payload.text, /Faturamento bruto/);
  assert.match(payload.text, /Total de atendimentos: 18/);
});

test('sendPeriodReportEmail sends using payload recipients and returns metadata', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked period report');
  let capturedConfig = null;
  let capturedMessage = null;

  const result = await sendPeriodReportEmail({
    report: baseReport,
    startDate: '2026-06-01',
    endDate: '2026-06-10',
    to: ['admin@example.com'],
    pdfBuffer,
    env: smtpEnv,
    createTransport: (config) => {
      capturedConfig = config;
      return {
        async sendMail(message) {
          capturedMessage = message;
        },
      };
    },
  });

  assert.equal(capturedConfig.host, 'smtp.example.com');
  assert.equal(capturedConfig.port, 465);
  assert.equal(capturedConfig.secure, true);
  assert.equal(capturedMessage.attachments[0].content.slice(0, 4).toString('utf8'), '%PDF');
  assert.deepEqual(result, {
    success: true,
    recipients: ['admin@example.com'],
    subject: 'Relatório por período - Barbearia - 2026-06-01 a 2026-06-10',
    attachment: 'period-report-2026-06-01-to-2026-06-10.pdf',
  });
});

test('sendPeriodReportEmail returns recipients from env when payload is omitted', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked period report');
  let capturedMessage = null;

  const result = await sendPeriodReportEmail({
    report: baseReport,
    startDate: '2026-06-01',
    endDate: '2026-06-10',
    pdfBuffer,
    env: smtpEnv,
    createTransport: () => ({
      async sendMail(message) {
        capturedMessage = message;
      },
    }),
  });

  assert.equal(capturedMessage.to, 'owner@example.com, manager@example.com');
  assert.deepEqual(result.recipients, ['owner@example.com', 'manager@example.com']);
});

test('sendPeriodReportEmail throws controlled error when recipients are missing', async () => {
  await assert.rejects(
    () => sendPeriodReportEmail({
      report: baseReport,
      startDate: '2026-06-01',
      endDate: '2026-06-10',
      pdfBuffer: Buffer.from('%PDF-1.7 mocked period report'),
      env: {
        ...smtpEnv,
        DAILY_REPORT_EMAIL_TO: '',
      },
      createTransport: () => ({
        async sendMail() {},
      }),
    }),
    (error) => error.code === 'PERIOD_REPORT_RECIPIENTS_REQUIRED'
  );
});

test('sendPeriodReportEmail throws controlled error when SMTP config is missing', async () => {
  await assert.rejects(
    () => sendPeriodReportEmail({
      report: baseReport,
      startDate: '2026-06-01',
      endDate: '2026-06-10',
      to: ['admin@example.com'],
      pdfBuffer: Buffer.from('%PDF-1.7 mocked period report'),
      env: {
        ...smtpEnv,
        SMTP_PASS: '',
      },
      createTransport: () => ({
        async sendMail() {},
      }),
    }),
    (error) => error.code === 'SMTP_NOT_CONFIGURED'
  );
});
