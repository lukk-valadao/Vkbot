const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_TIMEZONE,
  createGetPeriodReportHandler,
  createGetPeriodReportPdfHandler,
  createSendPeriodReportHandler,
  validatePeriodParams,
} = require('../controllers/periodReportController');

const createMockRes = () => {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
};

test('validatePeriodParams rejects missing startDate, endDate and inverted period', () => {
  assert.equal(validatePeriodParams({ startDate: '', endDate: '2026-06-10' }), 'startDate is required. Use YYYY-MM-DD.');
  assert.equal(validatePeriodParams({ startDate: '2026-06-01', endDate: '' }), 'endDate is required. Use YYYY-MM-DD.');
  assert.equal(validatePeriodParams({ startDate: '2026-06-10', endDate: '2026-06-01' }), 'startDate must be less than or equal to endDate.');
});

test('period report endpoint returns JSON payload for valid period', async () => {
  const expected = {
    period: { startDate: '2026-06-01', endDate: '2026-06-10' },
    timezone: DEFAULT_TIMEZONE,
    summary: { faturamento_bruto: 1000 },
  };
  const handler = createGetPeriodReportHandler({
    buildReport: async (pool, options) => {
      assert.equal(pool.name, 'fake-pool');
      assert.deepEqual(options, {
        startDate: '2026-06-01',
        endDate: '2026-06-10',
        timezone: DEFAULT_TIMEZONE,
      });
      return expected;
    },
  });

  const req = {
    query: { startDate: '2026-06-01', endDate: '2026-06-10' },
    app: { locals: { pool: { name: 'fake-pool' } } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, expected);
});

test('period report endpoint rejects missing startDate', async () => {
  const handler = createGetPeriodReportHandler();
  const req = {
    query: { endDate: '2026-06-10' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    error: 'startDate is required. Use YYYY-MM-DD.',
  });
});

test('period report endpoint rejects missing endDate', async () => {
  const handler = createGetPeriodReportHandler();
  const req = {
    query: { startDate: '2026-06-01' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    error: 'endDate is required. Use YYYY-MM-DD.',
  });
});

test('period report endpoint rejects inverted period', async () => {
  const handler = createGetPeriodReportHandler();
  const req = {
    query: { startDate: '2026-06-11', endDate: '2026-06-10' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    error: 'startDate must be less than or equal to endDate.',
  });
});

test('period report pdf endpoint returns application/pdf buffer', async () => {
  const report = {
    period: { startDate: '2026-06-01', endDate: '2026-06-10' },
    timezone: DEFAULT_TIMEZONE,
  };
  const pdfBuffer = Buffer.from('%PDF-1.7 mocked period content');
  const handler = createGetPeriodReportPdfHandler({
    buildReport: async (_pool, options) => {
      assert.deepEqual(options, {
        startDate: '2026-06-01',
        endDate: '2026-06-10',
        timezone: DEFAULT_TIMEZONE,
      });
      return report;
    },
    buildPdf: async (input) => {
      assert.deepEqual(input, report);
      return pdfBuffer;
    },
  });

  const req = {
    query: { startDate: '2026-06-01', endDate: '2026-06-10' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Content-Type'], 'application/pdf');
  assert.equal(res.headers['Content-Disposition'], 'attachment; filename="period-report-2026-06-01-to-2026-06-10.pdf"');
  assert.equal(res.body, pdfBuffer);
});

test('period report send endpoint sends email using generated pdf', async () => {
  const report = {
    period: { startDate: '2026-06-01', endDate: '2026-06-10' },
    timezone: DEFAULT_TIMEZONE,
    summary: { faturamento_bruto: 500, comissao_total_pagar: 100, receita_liquida_empresa: 400 },
  };
  const pdfBuffer = Buffer.from('%PDF-1.7 period send content');
  const handler = createSendPeriodReportHandler({
    buildReport: async (_pool, options) => {
      assert.deepEqual(options, {
        startDate: '2026-06-01',
        endDate: '2026-06-10',
        timezone: DEFAULT_TIMEZONE,
      });
      return report;
    },
    buildPdf: async (input) => {
      assert.deepEqual(input, report);
      return pdfBuffer;
    },
    sendEmail: async ({ report: inputReport, startDate, endDate, to, pdfBuffer: inputPdf }) => {
      assert.deepEqual(inputReport, report);
      assert.equal(startDate, '2026-06-01');
      assert.equal(endDate, '2026-06-10');
      assert.deepEqual(to, ['admin@exemplo.com']);
      assert.equal(inputPdf.slice(0, 4).toString('utf8'), '%PDF');
      return {
        recipients: ['admin@exemplo.com'],
        attachment: 'period-report-2026-06-01-to-2026-06-10.pdf',
      };
    },
  });

  const req = {
    body: {
      startDate: '2026-06-01',
      endDate: '2026-06-10',
      to: ['admin@exemplo.com'],
    },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Period report sent successfully.',
    startDate: '2026-06-01',
    endDate: '2026-06-10',
    recipients: ['admin@exemplo.com'],
    attachment: 'period-report-2026-06-01-to-2026-06-10.pdf',
  });
});

test('period report send endpoint returns SMTP error when SMTP is not configured', async () => {
  const handler = createSendPeriodReportHandler({
    buildReport: async () => ({ period: { startDate: '2026-06-01', endDate: '2026-06-10' } }),
    buildPdf: async () => Buffer.from('%PDF-1.7'),
    sendEmail: async () => {
      const error = new Error('missing smtp');
      error.code = 'SMTP_NOT_CONFIGURED';
      throw error;
    },
  });

  const req = {
    body: {
      startDate: '2026-06-01',
      endDate: '2026-06-10',
      to: ['admin@exemplo.com'],
    },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, {
    error: 'SMTP is not configured for period report delivery.',
  });
});
