const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { newDb } = require('pg-mem');
const { getQueueSnapshot, selectNextProfessional } = require('../services/queueService');

// Use pg-mem in-memory Postgres for integration tests (isolated, no external DB)
const mem = newDb();
const pg = mem.adapters.createPg();
const pool = new pg.Pool();

const TEST_PROFS = [
  { id: 'ti_p1', name: 'AAA Test1' },
  { id: 'ti_p2', name: 'BBB Test2' },
  { id: 'ti_p3', name: 'CCC Test3' },
];

async function resetQueueState() {
  const ids = TEST_PROFS.map(p => p.id);
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  await pool.query(`DELETE FROM tanto_faz_assignments WHERE professional_id IN (${placeholders})`, ids);
  await pool.query(`DELETE FROM appointments WHERE professional_id IN (${placeholders})`, ids);
  await pool.query("INSERT INTO tanto_faz_meta (id, current_round) VALUES (1,1) ON CONFLICT (id) DO UPDATE SET current_round = 1");
  await pool.query('UPDATE tanto_faz_meta SET current_round = 1 WHERE id = 1');
}

async function ensureTestProfessionals() {
  for (const p of TEST_PROFS) {
    await pool.query(
      `INSERT INTO professionals (id, name, active) VALUES ($1, $2, true) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, active = true`,
      [p.id, p.name]
    );
  }
}

async function insertAppointment({ professionalId, professionalName, appointmentDate, status, appointmentTime = '09:00', endTime = '09:30' }) {
  await pool.query(
    `INSERT INTO appointments (
      id, phone_id, service_id, service_name, professional_id, professional_name,
      appointment_date, appointment_time, end_time, duration_min, status, price, items, total_price
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,30,$10,0,'[]',0)`,
    [crypto.randomUUID(), 'ph_test', 'svc_test', 'Svc Test', professionalId, professionalName, appointmentDate, appointmentTime, endTime, status]
  );
}

async function cleanupTestProfessionals() {
  const ids = TEST_PROFS.map(p => p.id);
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  await pool.query(`DELETE FROM tanto_faz_assignments WHERE professional_id IN (${placeholders})`, ids);
  await pool.query(`DELETE FROM appointments WHERE professional_id IN (${placeholders})`, ids);
  await pool.query(`DELETE FROM professionals WHERE id IN (${placeholders})`, ids);
  await pool.query('UPDATE tanto_faz_meta SET current_round = 1 WHERE id = 1');
}

test.before(async () => {
  // Create schema in pg-mem to mimic required tables
  await pool.query(`
    CREATE TABLE professionals (
      id VARCHAR(50) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      active BOOLEAN DEFAULT true
    );

    CREATE TABLE tanto_faz_meta (
      id INT PRIMARY KEY DEFAULT 1,
      current_round BIGINT NOT NULL DEFAULT 1
    );

    INSERT INTO tanto_faz_meta (id, current_round) VALUES (1,1) ON CONFLICT DO NOTHING;

    CREATE TABLE tanto_faz_assignments (
      id SERIAL PRIMARY KEY,
      round BIGINT NOT NULL,
      professional_id VARCHAR(50) NOT NULL,
      company_id VARCHAR(50),
      assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE appointments (
      id UUID PRIMARY KEY,
      phone_id VARCHAR(50),
      service_id VARCHAR(50),
      service_name VARCHAR(100),
      professional_id VARCHAR(50),
      professional_name VARCHAR(100),
      appointment_date DATE,
      appointment_time TIME,
      end_time TIME,
      duration_min INT,
      status VARCHAR(30),
      price NUMERIC,
      items JSONB,
      total_price NUMERIC
    );
  `);

  await ensureTestProfessionals();
  await resetQueueState();
});

test.after(async () => {
  await cleanupTestProfessionals();
  await pool.end();
});

test('1) First tanto faz assigns first eligible professional (round 1)', async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const chosen = await selectNextProfessional(client, null);
    await client.query('COMMIT');

    assert.ok(chosen, 'Should have chosen a professional');
    assert.strictEqual(chosen.id, TEST_PROFS[0].id, 'First chosen should be the first by name');

    const assRes = await pool.query('SELECT * FROM tanto_faz_assignments WHERE professional_id = $1', [chosen.id]);
    assert.ok(assRes.rowCount >= 1, 'Assignment row must be persisted');
  } finally {
    client.release();
  }
});

test('2) Second tanto faz assigns another professional in same round', async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const chosen1 = await selectNextProfessional(client, null);
    const chosen2 = await selectNextProfessional(client, null);
    await client.query('COMMIT');

    // ensure two distinct picks
    assert.ok(chosen1 && chosen2, 'Both selections must exist');
    assert.notStrictEqual(chosen1.id, chosen2.id, 'Second pick should be different from first in same round');
  } finally {
    client.release();
  }
});

test('3) After all participated, new round starts and selection loops', async () => {
  // consume remaining professionals in current round
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // pick until available picks exhausted
    const picks = [];
    for (let i = 0; i < TEST_PROFS.length + 1; i++) {
      const ch = await selectNextProfessional(client, null);
      if (ch) picks.push(ch.id);
    }
    await client.query('COMMIT');

    // After consuming all, we should have at least one repeat indicating round advance
    assert.ok(picks.length >= TEST_PROFS.length, 'Should have selected at least as many as professionals');
    const firstIds = picks.slice(0, TEST_PROFS.length);
    const next = picks[TEST_PROFS.length];
    if (next) {
      assert.strictEqual(next, firstIds[0], 'After full round, selection should loop to first again');
    }
  } finally {
    client.release();
  }
});

test('4) Queue state persists in DB (meta and assignments exist)', async () => {
  const metaRes = await pool.query('SELECT current_round FROM tanto_faz_meta WHERE id = 1');
  assert.ok(metaRes.rowCount === 1, 'Meta row must exist');
  assert.ok(Number(metaRes.rows[0].current_round) >= 1, 'current_round should be >= 1');

  const assignRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM tanto_faz_assignments WHERE professional_id = ANY($1)', [TEST_PROFS.map(p => p.id)]);
  assert.ok(Number(assignRes.rows[0].cnt) > 0, 'There should be assignment rows for test professionals');
});

test('5) Manual appointment (with professional_id) does not alter the queue', async () => {
  // Count assignments before manual insert
  const ids = TEST_PROFS.map(p => p.id);
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
  const before = await pool.query(`SELECT COUNT(*)::int AS cnt FROM tanto_faz_assignments WHERE professional_id IN (${placeholders})`, ids);
  const beforeCnt = Number(before.rows[0].cnt);

  // Insert appointment with manual professional_id (simulate external flow)
  await insertAppointment({
    professionalId: TEST_PROFS[0].id,
    professionalName: TEST_PROFS[0].name,
    appointmentDate: '2026-06-01',
    status: 'scheduled',
  });

  const after = await pool.query(`SELECT COUNT(*)::int AS cnt FROM tanto_faz_assignments WHERE professional_id IN (${placeholders})`, ids);
  const afterCnt = Number(after.rows[0].cnt);

  assert.strictEqual(afterCnt, beforeCnt, 'Manual appointment should not create a tanto_faz assignment');
});

test('6) Selecting when no active professionals returns null (controlled)', async () => {
  // Temporarily remove test professionals so no active professionals remain
  const ids2 = TEST_PROFS.map(p => p.id);
  const placeholders2 = ids2.map((_, i) => `$${i + 1}`).join(',');
  await pool.query(`DELETE FROM professionals WHERE id IN (${placeholders2})`, ids2);
  const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM professionals WHERE active = true');
  assert.strictEqual(Number(cntRes.rows[0].cnt), 0, 'There should be no active professionals after delete');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const chosen = await selectNextProfessional(client, null);
    await client.query('COMMIT');
    assert.strictEqual(chosen, null, 'When no active professionals, selection should return null');
  } finally {
    client.release();
    // restore
    await ensureTestProfessionals();
  }
});

test('7) Round-robin stays theoretical while recommendation prefers lower operational load', async () => {
  await resetQueueState();
  await pool.query(`UPDATE professionals SET active = false WHERE id IN ($1, $2, $3)`, TEST_PROFS.map((professional) => professional.id));

  const customProfs = [
    { id: 'tf_davi', name: 'Davi' },
    { id: 'tf_luciano', name: 'Luciano' },
  ];

  for (const professional of customProfs) {
    await pool.query(
      `INSERT INTO professionals (id, name, active) VALUES ($1, $2, true) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, active = true`,
      [professional.id, professional.name]
    );
  }

  await pool.query(
    'INSERT INTO tanto_faz_assignments (round, professional_id, company_id) VALUES (1, $1, NULL)',
    ['tf_davi']
  );

  await insertAppointment({
    professionalId: 'tf_luciano',
    professionalName: 'Luciano',
    appointmentDate: '2026-06-01',
    status: 'in_progress',
  });
  await insertAppointment({
    professionalId: 'tf_luciano',
    professionalName: 'Luciano',
    appointmentDate: '2026-06-01',
    status: 'scheduled',
    appointmentTime: '10:00',
    endTime: '10:30',
  });
  await insertAppointment({
    professionalId: 'tf_davi',
    professionalName: 'Davi',
    appointmentDate: '2026-06-01',
    status: 'scheduled',
    appointmentTime: '11:00',
    endTime: '11:30',
  });

  const snapshot = await getQueueSnapshot(pool, null, '2026-06-01');

  assert.strictEqual(snapshot.da_vez_rodizio?.name, 'Luciano');
  assert.strictEqual(snapshot.recomendado_agora?.name, 'Davi');

  await pool.query("DELETE FROM appointments WHERE professional_id IN ('tf_davi', 'tf_luciano')");
  await pool.query("DELETE FROM tanto_faz_assignments WHERE professional_id IN ('tf_davi', 'tf_luciano')");
  await pool.query("DELETE FROM professionals WHERE id IN ('tf_davi', 'tf_luciano')");
  await pool.query(`UPDATE professionals SET active = true WHERE id IN ($1, $2, $3)`, TEST_PROFS.map((professional) => professional.id));
});

test('8) Any appointment keeps persisting the chosen professional in tanto_faz_assignments', async () => {
  await resetQueueState();

  await insertAppointment({
    professionalId: TEST_PROFS[0].id,
    professionalName: TEST_PROFS[0].name,
    appointmentDate: '2026-06-01',
    status: 'in_progress',
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const chosen = await selectNextProfessional(client, null, '2026-06-01');
    await client.query('COMMIT');

    assert.ok(chosen, 'Any selection should choose a professional');

    const persisted = await pool.query(
      'SELECT round, professional_id FROM tanto_faz_assignments WHERE professional_id = $1 ORDER BY id DESC LIMIT 1',
      [chosen.id]
    );

    assert.strictEqual(persisted.rowCount, 1, 'Chosen professional must be persisted in assignments');
    assert.strictEqual(persisted.rows[0].professional_id, chosen.id);
  } finally {
    client.release();
  }
});
