const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildDailyReportEmailPayload,
  resolveDailyReportRecipients,
  sendDailyReportEmail,
} = require('../services/dailyReportEmailService');

const baseReport = {
  date: '2026-06-09',
  company: { name: 'Barbearia', phone: '', address: '', instagram: '' },
  summary: {
    completed_count: 8,
    cancelled_count: 1,
    no_show_count: 2,
  },
  finance: {
    gross: 720,
    commissions: 240,
    company_net: 480,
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

test('resolveDailyReportRecipients prioritizes payload and falls back to env', () => {
  assert.deepEqual(resolveDailyReportRecipients(['admin@example.com'], smtpEnv), ['admin@example.com']);
  assert.deepEqual(resolveDailyReportRecipients(undefined, smtpEnv), ['owner@example.com', 'manager@example.com']);
  assert.deepEqual(resolveDailyReportRecipients([], { DAILY_REPORT_EMAIL_TO: '' }), []);
});

test('buildDailyReportEmailPayload builds subject, summary and PDF attachment', () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked daily report');
  const payload = buildDailyReportEmailPayload({
    report: baseReport,
    date: '2026-06-09',
    recipients: ['admin@example.com'],
    pdfBuffer,
    env: smtpEnv,
  });

  assert.equal(payload.subject, 'Relatório diário - Barbearia - 2026-06-09');
  assert.equal(payload.to, 'admin@example.com');
  assert.equal(payload.attachments[0].filename, 'daily-report-2026-06-09.pdf');
  assert.equal(payload.attachments[0].content.slice(0, 4).toString('utf8'), '%PDF');
  assert.match(payload.text, /Concluídos: 8/);
  assert.match(payload.text, /Cancelados: 1/);
});

test('sendDailyReportEmail sends using payload recipients and returns metadata', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked daily report');
  let capturedConfig = null;
  let capturedMessage = null;

  const result = await sendDailyReportEmail({
    report: baseReport,
    date: '2026-06-09',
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
    subject: 'Relatório diário - Barbearia - 2026-06-09',
    attachment: 'daily-report-2026-06-09.pdf',
  });
});

test('sendDailyReportEmail returns recipients from env when payload is omitted', async () => {
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked daily report');
  let capturedMessage = null;

  const result = await sendDailyReportEmail({
    report: baseReport,
    date: '2026-06-09',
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

test('sendDailyReportEmail throws controlled error when recipients are missing', async () => {
  await assert.rejects(
    () => sendDailyReportEmail({
      report: baseReport,
      date: '2026-06-09',
      pdfBuffer: Buffer.from('%PDF-1.7 mocked daily report'),
      env: {
        ...smtpEnv,
        DAILY_REPORT_EMAIL_TO: '',
      },
      createTransport: () => ({
        async sendMail() {},
      }),
    }),
    (error) => error.code === 'DAILY_REPORT_RECIPIENTS_REQUIRED'
  );
});

test('sendDailyReportEmail throws controlled error when SMTP config is missing', async () => {
  await assert.rejects(
    () => sendDailyReportEmail({
      report: baseReport,
      date: '2026-06-09',
      to: ['admin@example.com'],
      pdfBuffer: Buffer.from('%PDF-1.7 mocked daily report'),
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
