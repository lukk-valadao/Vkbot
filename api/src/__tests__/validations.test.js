const test = require('node:test');
const assert = require('node:assert/strict');
const {
  authLoginSchema,
  dbRowBodySchema,
  exportRecipientSchema,
  appointmentStatusSchema,
  appointmentItemSchema,
  userCreateSchema,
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

test('appointmentItemSchema keeps legacy items compatible', () => {
  const result = appointmentItemSchema.parse({ name: 'Pomada', price: 25 });
  assert.equal(result.name, 'Pomada');
  assert.equal(result.price, 25);
});

test('appointmentItemSchema validates quantity greater than zero', () => {
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'product',
    item_id: 'prd_001',
    description: 'Pomada',
    quantity: 0,
    unit_price: 10,
  }));
});

test('appointmentItemSchema validates non-negative unit_price', () => {
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'service',
    item_id: 'svc_001',
    description: 'Corte',
    quantity: 1,
    unit_price: -1,
  }));
});

test('appointmentItemSchema validates commission_percent boundaries', () => {
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'product',
    item_id: 'prd_002',
    description: 'Gel',
    quantity: 1,
    unit_price: 10,
    commission_percent: -0.01,
  }));

  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'product',
    item_id: 'prd_003',
    description: 'Gel',
    quantity: 1,
    unit_price: 10,
    commission_percent: 100.01,
  }));
});

test('userCreateSchema requires password for professional users too', () => {
  assert.throws(() => userCreateSchema.parse({
    name: 'Luciano',
    role: 'professional',
    cargo: 'barbeiro',
  }));

  const result = userCreateSchema.parse({
    name: 'Luciano',
    role: 'professional',
    cargo: 'barbeiro',
    password: 'senhaSegura123',
  });
  assert.equal(result.role, 'professional');
});

test('appointmentItemSchema validates discount items', () => {
  // 3. desconto negativo aceito
  const discountOk = appointmentItemSchema.parse({
    item_type: 'discount',
    description: 'Desconto de R$10',
    quantity: 1,
    unit_price: -10,
  });
  assert.equal(discountOk.item_type, 'discount');
  assert.equal(discountOk.unit_price, -10);

  // 4. desconto positivo rejeitado
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'discount',
    description: 'Desconto positivo',
    quantity: 1,
    unit_price: 10,
  }));

  // 5. desconto zero rejeitado
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'discount',
    description: 'Desconto zero',
    quantity: 1,
    unit_price: 0,
  }));

  // 6. desconto com quantity !== 1 rejeitado
  assert.throws(() => appointmentItemSchema.parse({
    item_type: 'discount',
    description: 'Desconto quantia',
    quantity: 2,
    unit_price: -10,
  }));
});
