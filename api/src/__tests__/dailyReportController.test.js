const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_TIMEZONE,
  createGetDailyReportHandler,
  isValidDateParam,
} = require('../controllers/dailyReportController');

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
  };
};

test('daily report endpoint returns report for explicit date', async () => {
  const expected = {
    date: '2026-06-09',
    timezone: DEFAULT_TIMEZONE,
    company: { name: 'Barbearia', phone: '', address: '', instagram: '' },
    summary: { completed_count: 0, cancelled_count: 0, no_show_count: 0, scheduled_tomorrow_count: 0 },
    finance: { gross: 0, commissions: 0, company_net: 0, average_ticket: 0 },
    professionals: [],
    services: [],
    products: [],
    tomorrowSchedule: [],
    alerts: [],
  };

  const handler = createGetDailyReportHandler({
    buildReport: async (pool, options) => {
      assert.equal(pool.name, 'fake-pool');
      assert.deepEqual(options, {
        date: '2026-06-09',
        timezone: DEFAULT_TIMEZONE,
      });
      return expected;
    },
  });

  const req = {
    query: { date: '2026-06-09' },
    app: { locals: { pool: { name: 'fake-pool' } } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, expected);
});

test('daily report endpoint uses Sao Paulo current date when query param is omitted', async () => {
  const handler = createGetDailyReportHandler({
    getCurrentDate: () => '2026-06-10',
    buildReport: async (_pool, options) => {
      assert.deepEqual(options, {
        date: '2026-06-10',
        timezone: DEFAULT_TIMEZONE,
      });
      return { date: options.date, timezone: options.timezone };
    },
  });

  const req = {
    query: {},
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    date: '2026-06-10',
    timezone: DEFAULT_TIMEZONE,
  });
});

test('daily report endpoint rejects invalid date format', async () => {
  const handler = createGetDailyReportHandler({
    buildReport: async () => {
      throw new Error('should not be called');
    },
  });

  const req = {
    query: { date: '10-06-2026' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    error: 'Invalid date format. Use YYYY-MM-DD.',
  });
});

test('daily report endpoint returns 500 when service fails', async () => {
  const handler = createGetDailyReportHandler({
    buildReport: async () => {
      throw new Error('db unavailable');
    },
  });

  const req = {
    query: { date: '2026-06-09' },
    app: { locals: { pool: {} } },
  };
  const res = createMockRes();

  await handler(req, res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, {
    error: 'Failed to build daily report',
  });
});

test('isValidDateParam validates YYYY-MM-DD dates strictly', () => {
  assert.equal(isValidDateParam('2026-06-09'), true);
  assert.equal(isValidDateParam('2026-02-30'), false);
  assert.equal(isValidDateParam('09-06-2026'), false);
});
