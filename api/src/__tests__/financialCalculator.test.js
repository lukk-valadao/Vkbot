const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateAppointmentFinancials, sanitizeDescription } = require('../services/financialCalculator');

test('calculateAppointmentFinancials handles service-only appointments', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_only',
      description: 'Corte',
      quantity: 1,
      unit_price: 40.0,
    },
  ]);

  assert.equal(result.total_gross_amount, 40.0);
  assert.equal(result.total_commission_amount, 20.0);
  assert.equal(result.total_company_net_amount, 20.0);
  assert.equal(result.items[0].commission_percent, 50.0);
});

test('calculateAppointmentFinancials handles product-only appointments', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'product',
      item_id: 'prd_only',
      description: 'Pomada',
      quantity: 1,
      unit_price: 30.0,
    },
  ]);

  assert.equal(result.total_gross_amount, 30.0);
  assert.equal(result.total_commission_amount, 3.0);
  assert.equal(result.total_company_net_amount, 27.0);
  assert.equal(result.items[0].commission_percent, 10.0);
});

test('calculateAppointmentFinancials applies global defaults when no commission percent is provided', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_001',
      description: 'Corte simples',
      quantity: 1,
      unit_price: 100.0,
    },
    {
      item_type: 'product',
      item_id: 'prd_001',
      description: 'Pomada',
      quantity: 2,
      unit_price: 25.0,
    },
  ]);

  assert.equal(result.total_gross_amount, 150.0);
  assert.equal(result.service_gross_amount, 100.0);
  assert.equal(result.product_gross_amount, 50.0);
  assert.equal(result.service_commission_amount, 50.0);
  assert.equal(result.product_commission_amount, 5.0);
  assert.equal(result.total_commission_amount, 55.0);
  assert.equal(result.total_company_net_amount, 95.0);
});

test('calculateAppointmentFinancials uses professional defaults when provided', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_002',
      description: 'Barba completa',
      quantity: 1,
      unit_price: 80.0,
    },
    {
      item_type: 'product',
      item_id: 'prd_002',
      description: 'Shampoo',
      quantity: 3,
      unit_price: 20.0,
    },
  ], {
    default_service_commission_percent: 30,
    default_product_commission_percent: 20,
  });

  assert.equal(result.service_commission_amount, 24.0);
  assert.equal(result.product_commission_amount, 12.0);
  assert.equal(result.total_commission_amount, 36.0);
  assert.equal(result.total_company_net_amount, 104.0);
});

test('calculateAppointmentFinancials uses explicit service commission over defaults', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_003',
      description: 'Tratamento',
      quantity: 1,
      unit_price: 200.0,
      commission_percent: 20,
    },
  ], {
    default_service_commission_percent: 10,
  });

  assert.equal(result.items[0].commission_amount, 40.0);
  assert.equal(result.total_commission_amount, 40.0);
});

test('calculateAppointmentFinancials uses explicit product commission over defaults', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'product',
      item_id: 'prd_020',
      description: 'Modelador',
      quantity: 1,
      unit_price: 50.0,
      commission_percent: 25,
    },
  ], {
    default_product_commission_percent: 10,
  });

  assert.equal(result.items[0].commission_amount, 12.5);
  assert.equal(result.items[0].company_net_amount, 37.5);
});

test('calculateAppointmentFinancials sanitizes description and trims whitespace', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'product',
      item_id: 'prd_003',
      description: '   Pomada\u0000 evil\n',
      quantity: 1,
      unit_price: 30.0,
    },
  ]);

  assert.equal(result.items[0].description, 'Pomada evil');
});

test('sanitizeDescription removes control chars and collapses whitespace', () => {
  assert.equal(sanitizeDescription('  A\tB\u0000 \n C  '), 'A B C');
});

test('calculateAppointmentFinancials supports quantity greater than 1', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'product',
      item_id: 'prd_bulk',
      description: 'Shampoo',
      quantity: 3,
      unit_price: 20.0,
    },
  ]);

  assert.equal(result.total_gross_amount, 60.0);
  assert.equal(result.total_commission_amount, 6.0);
  assert.equal(result.total_company_net_amount, 54.0);
});

test('calculateAppointmentFinancials rejects invalid item_type values', () => {
  assert.throws(
    () => calculateAppointmentFinancials([
      {
        item_type: 'serviceX',
        item_id: 'svc_004',
        description: 'Invalid type',
        quantity: 1,
        unit_price: 10.0,
      },
    ]),
    {
      name: 'RangeError',
      message: 'item_type must be service or product',
    }
  );
});

test('calculateAppointmentFinancials rejects negative quantity and unit_price', () => {
  assert.throws(() => calculateAppointmentFinancials([
    {
      item_type: 'product',
      item_id: 'prd_004',
      description: 'Negative quantity',
      quantity: -1,
      unit_price: 10.0,
    },
  ]));

  assert.throws(() => calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_005',
      description: 'Negative price',
      quantity: 1,
      unit_price: -10.0,
    },
  ]));
});

test('calculateAppointmentFinancials rejects invalid commission_percent values', () => {
  assert.throws(
    () => calculateAppointmentFinancials([
      {
        item_type: 'service',
        item_id: 'svc_006',
        description: 'Bad commission',
        quantity: 1,
        unit_price: 100.0,
        commission_percent: 150,
      },
    ]),
    {
      name: 'RangeError',
      message: 'Commission percent must be between 0 and 100',
    }
  );
});

test('calculateAppointmentFinancials rejects commission_percent below 0', () => {
  assert.throws(
    () => calculateAppointmentFinancials([
      {
        item_type: 'product',
        item_id: 'prd_negative_commission',
        description: 'Bad commission',
        quantity: 1,
        unit_price: 25.0,
        commission_percent: -1,
      },
    ]),
    {
      name: 'RangeError',
      message: 'Commission percent must be between 0 and 100',
    }
  );
});

test('calculateAppointmentFinancials accepts commission_percent = 0 (no commission)', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_zero',
      description: 'Teste zero',
      quantity: 1,
      unit_price: 100.0,
      commission_percent: 0,
    },
    {
      item_type: 'product',
      item_id: 'prd_zero',
      description: 'Produto zero',
      quantity: 2,
      unit_price: 25.0,
      commission_percent: 0,
    },
  ]);

  assert.equal(result.items[0].commission_percent, 0.0);
  assert.equal(result.items[0].commission_amount, 0.0);
  assert.equal(result.items[1].commission_percent, 0.0);
  assert.equal(result.items[1].commission_amount, 0.0);
  assert.equal(result.total_commission_amount, 0.0);
});

test('calculateAppointmentFinancials accepts commission_percent = 100 (full commission)', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_full',
      description: 'Teste full',
      quantity: 1,
      unit_price: 80.0,
      commission_percent: 100,
    },
    {
      item_type: 'product',
      item_id: 'prd_full',
      description: 'Produto full',
      quantity: 1,
      unit_price: 20.0,
      commission_percent: 100,
    },
  ]);

  assert.equal(result.items[0].commission_percent, 100.0);
  assert.equal(result.items[0].commission_amount, 80.0);
  assert.equal(result.items[1].commission_percent, 100.0);
  assert.equal(result.items[1].commission_amount, 20.0);
  assert.equal(result.total_commission_amount, 100.0);
});

test('calculateAppointmentFinancials supports discount items', () => {
  const result = calculateAppointmentFinancials([
    {
      item_type: 'service',
      item_id: 'svc_001',
      description: 'Corte',
      quantity: 1,
      unit_price: 50.0,
      commission_percent: 50,
    },
    {
      item_type: 'discount',
      description: 'Cupom de Desconto',
      quantity: 1,
      unit_price: -10.0,
    },
  ]);

  // 7. calculadora registra comissão zero para desconto
  assert.equal(result.items[1].commission_percent, 0.0);
  assert.equal(result.items[1].commission_amount, 0.0);

  // 8. total líquido reduz com desconto
  // bruto = 50 - 10 = 40
  // comissao = 25
  // liquido = bruto - comissao = 40 - 25 = 15
  assert.equal(result.total_gross_amount, 40.0);
  assert.equal(result.total_commission_amount, 25.0);
  assert.equal(result.total_company_net_amount, 15.0);

  // Desconto não entra como produto
  assert.equal(result.product_gross_amount, 0.0);

  // Rejeita desconto positivo
  assert.throws(() => calculateAppointmentFinancials([
    {
      item_type: 'discount',
      description: 'Cupom positivo',
      quantity: 1,
      unit_price: 10.0,
    }
  ]));

  // Rejeita desconto com quantity !== 1
  assert.throws(() => calculateAppointmentFinancials([
    {
      item_type: 'discount',
      description: 'Cupom qtd',
      quantity: 2,
      unit_price: -10.0,
    }
  ]));
});
