const test = require('node:test');
const assert = require('node:assert/strict');
const {
  authLoginSchema,
  dbRowBodySchema,
  exportRecipientSchema,
  appointmentStatusSchema,
} = require('../schemas/validations');

test('authLoginSchema accepts valid credentials payload', () => {
  const result = authLoginSchema.parse({ login: 'admin@example.com', password: 'secret123' });
  assert.equal(result.login, 'admin@example.com');
});

test('authLoginSchema rejects missing password', () => {
  assert.throws(() => authLoginSchema.parse({ login: 'admin' }));
});

test('dbRowBodySchema rejects unsafe column names', () => {
  assert.throws(() => dbRowBodySchema.parse({ 'name"; DROP TABLE users; --': 'bad' }));
});

test('exportRecipientSchema validates email format', () => {
  assert.throws(() => exportRecipientSchema.parse({ email: 'not-an-email' }));
  assert.equal(exportRecipientSchema.parse({ email: 'ops@example.com' }).email, 'ops@example.com');
});

test('appointmentStatusSchema allows only known statuses', () => {
  assert.equal(appointmentStatusSchema.parse({ status: 'completed' }).status, 'completed');
  assert.throws(() => appointmentStatusSchema.parse({ status: 'hacked' }));
});
