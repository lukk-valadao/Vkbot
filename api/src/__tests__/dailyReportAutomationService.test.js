const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createDailyReportAutomationScheduler,
  getLocalDateParts,
  parseDailyReportScheduleTime,
  runAutomatedDailyReportOnce,
} = require('../services/dailyReportAutomationService');

function createMemoryPool() {
  const rows = new Map();

  return {
    rows,
    async query(text, params) {
      if (text.includes('INSERT INTO daily_report_dispatches')) {
        const [reportDate, scheduledTime, timezone, recipients] = params;
        if (rows.has(reportDate)) {
          return { rowCount: 0, rows: [] };
        }

        const row = {
          report_date: reportDate,
          status: 'sending',
          scheduled_time: scheduledTime,
          timezone,
          recipients,
          claimed_at: '2026-06-09T23:00:00.000Z',
          sent_at: null,
          error_message: null,
          metadata: {},
        };
        rows.set(reportDate, row);
        return { rowCount: 1, rows: [row] };
      }

      if (text.includes('SELECT report_date, status, scheduled_time, timezone, recipients, claimed_at, sent_at, error_message')) {
        const row = rows.get(params[0]);
        return { rowCount: row ? 1 : 0, rows: row ? [row] : [] };
      }

      if (text.includes("SET status = 'sent'")) {
        const row = rows.get(params[0]);
        row.status = 'sent';
        row.recipients = params[1];
        row.sent_at = '2026-06-09T23:05:00.000Z';
        row.error_message = null;
        row.metadata = {
          subject: params[2],
          attachment: params[3],
        };
        return { rowCount: 1, rows: [] };
      }

      if (text.includes("SET status = 'failed'")) {
        const row = rows.get(params[0]);
        row.status = 'failed';
        row.error_message = params[1];
        return { rowCount: 1, rows: [] };
      }

      throw new Error(`Unexpected query: ${text}`);
    },
  };
}

test('parseDailyReportScheduleTime validates HH:MM values', () => {
  const parsed = parseDailyReportScheduleTime('07:30');
  assert.equal(parsed.hour, 7);
  assert.equal(parsed.minute, 30);
  assert.equal(parsed.minuteOfDay, 450);

  assert.throws(() => parseDailyReportScheduleTime('7:30'));
  assert.throws(() => parseDailyReportScheduleTime('24:00'));
});

test('getLocalDateParts resolves Sao Paulo local date correctly', () => {
  const parts = getLocalDateParts(new Date('2026-06-10T02:30:00.000Z'), 'America/Sao_Paulo');
  assert.equal(parts.date, '2026-06-09');
  assert.equal(parts.hour, 23);
  assert.equal(parts.minute, 30);
});

test('runAutomatedDailyReportOnce sends once and marks dispatch as sent', async () => {
  const pool = createMemoryPool();
  const sentPayloads = [];
  const env = {
    DAILY_REPORT_AUTO_SEND_TIME: '20:00',
    DAILY_REPORT_EMAIL_TO: 'owner@example.com,manager@example.com',
  };

  const result = await runAutomatedDailyReportOnce({
    pool,
    env,
    now: new Date('2026-06-10T00:05:00.000Z'),
    buildReport: async (db, payload) => {
      assert.equal(db, pool);
      assert.equal(payload.date, '2026-06-09');
      assert.equal(payload.timezone, 'America/Sao_Paulo');
      return { company: { name: 'Barbearia' }, summary: {}, finance: {} };
    },
    buildPdf: async () => Buffer.from('pdf'),
    sendEmail: async (payload) => {
      sentPayloads.push(payload);
      return {
        recipients: ['owner@example.com', 'manager@example.com'],
        subject: 'Relatório diário - 2026-06-09',
        attachment: 'daily-report-2026-06-09.pdf',
      };
    },
    logger: {
      info() {},
      warn() {},
      error() {},
    },
  });

  assert.equal(result.status, 'sent');
  assert.equal(sentPayloads.length, 1);
  assert.equal(pool.rows.get('2026-06-09').status, 'sent');
  assert.deepEqual(sentPayloads[0].date, '2026-06-09');
});

test('runAutomatedDailyReportOnce blocks duplicate automatic send on same day', async () => {
  const pool = createMemoryPool();
  const env = {
    DAILY_REPORT_AUTO_SEND_TIME: '20:00',
    DAILY_REPORT_EMAIL_TO: 'owner@example.com',
  };

  const first = await runAutomatedDailyReportOnce({
    pool,
    env,
    now: new Date('2026-06-10T00:05:00.000Z'),
    buildReport: async () => ({ company: { name: 'Barbearia' }, summary: {}, finance: {} }),
    buildPdf: async () => Buffer.from('pdf'),
    sendEmail: async () => ({
      recipients: ['owner@example.com'],
      subject: 'Relatório diário - 2026-06-09',
      attachment: 'daily-report-2026-06-09.pdf',
    }),
    logger: {
      info() {},
      warn() {},
      error() {},
    },
  });

  let secondSendCalled = false;
  const second = await runAutomatedDailyReportOnce({
    pool,
    env,
    now: new Date('2026-06-10T00:06:00.000Z'),
    buildReport: async () => ({ company: { name: 'Barbearia' }, summary: {}, finance: {} }),
    buildPdf: async () => Buffer.from('pdf'),
    sendEmail: async () => {
      secondSendCalled = true;
      return {
        recipients: ['owner@example.com'],
        subject: 'Relatório diário - 2026-06-09',
        attachment: 'daily-report-2026-06-09.pdf',
      };
    },
    logger: {
      info() {},
      warn() {},
      error() {},
    },
  });

  assert.equal(first.status, 'sent');
  assert.equal(second.status, 'skipped_duplicate');
  assert.equal(secondSendCalled, false);
  assert.equal(pool.rows.get('2026-06-09').status, 'sent');
});

test('runAutomatedDailyReportOnce records failed status without retrying blindly', async () => {
  const pool = createMemoryPool();
  const env = {
    DAILY_REPORT_AUTO_SEND_TIME: '20:00',
    DAILY_REPORT_EMAIL_TO: 'owner@example.com',
  };

  const result = await runAutomatedDailyReportOnce({
    pool,
    env,
    now: new Date('2026-06-10T00:05:00.000Z'),
    buildReport: async () => ({ company: { name: 'Barbearia' }, summary: {}, finance: {} }),
    buildPdf: async () => Buffer.from('pdf'),
    sendEmail: async () => {
      throw new Error('SMTP timeout');
    },
    logger: {
      info() {},
      warn() {},
      error() {},
    },
  });

  assert.equal(result.status, 'failed');
  assert.equal(pool.rows.get('2026-06-09').status, 'failed');
  assert.equal(pool.rows.get('2026-06-09').error_message, 'SMTP timeout');
});

test('scheduler starts only when enabled and ticks once per local minute', async () => {
  const intervals = [];
  const clearCalls = [];
  const runCalls = [];

  const scheduler = createDailyReportAutomationScheduler({
    pool: {},
    env: {
      DAILY_REPORT_AUTO_SEND_ENABLED: 'true',
      DAILY_REPORT_AUTO_SEND_TIME: '20:00',
    },
    nowFn: () => new Date('2026-06-10T00:05:00.000Z'),
    setIntervalFn(fn, ms) {
      intervals.push({ fn, ms });
      return { id: 1 };
    },
    clearIntervalFn(handle) {
      clearCalls.push(handle);
    },
    runOnce: async (payload) => {
      runCalls.push(payload.now.toISOString());
    },
    logger: {
      info() {},
      warn() {},
      error() {},
    },
  });

  const started = scheduler.start();
  assert.equal(started, true);
  assert.equal(intervals.length, 1);
  assert.equal(intervals[0].ms, 30000);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(runCalls.length, 1);

  await intervals[0].fn();
  assert.equal(runCalls.length, 1);

  scheduler.stop();
  assert.equal(clearCalls.length, 1);
});
