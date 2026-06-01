const test = require('node:test');
const assert = require('node:assert/strict');
const { selectNextProfessional } = require('../services/queueService');

function makeFakeClient(professionals = []) {
  let meta = { current_round: 1 };
  const assignments = [];

  return {
    async query(text, params) {
      const t = String(text || '').toLowerCase();

      if (t.includes('select current_round from tanto_faz_meta')) {
        return { rowCount: 1, rows: [{ current_round: meta.current_round }] };
      }

      if (t.includes('update tanto_faz_meta set current_round')) {
        meta.current_round = params[0];
        return { rowCount: 1, rows: [] };
      }

      if (t.includes('select id, name from professionals')) {
        return { rowCount: professionals.length, rows: professionals.map(p => ({ id: p.id, name: p.name })) };
      }

      if (t.includes('select professional_id from tanto_faz_assignments where round')) {
        const round = params[0];
        return { rowCount: assignments.filter(a => a.round === round).length, rows: assignments.filter(a => a.round === round).map(a => ({ professional_id: a.professional_id })) };
      }

      if (t.includes('insert into tanto_faz_assignments')) {
        const [round, professional_id, company_id] = params;
        assignments.push({ round, professional_id, company_id });
        return { rowCount: 1, rows: [{ id: assignments.length }] };
      }

      return { rowCount: 0, rows: [] };
    }
  };
}

test('queueService assigns round-robin across professionals and advances round', async () => {
  const profs = [ { id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }, { id: 'c', name: 'Carlos' } ];
  const client = makeFakeClient(profs);

  const first = await selectNextProfessional(client, null);
  assert.strictEqual(first.id, 'a', 'First selection should be first professional');

  const second = await selectNextProfessional(client, null);
  assert.strictEqual(second.id, 'b', 'Second selection should be second professional');

  const third = await selectNextProfessional(client, null);
  assert.strictEqual(third.id, 'c', 'Third selection should be third professional');

  const fourth = await selectNextProfessional(client, null);
  // After all have received, round should advance and selection returns to first
  assert.strictEqual(fourth.id, 'a', 'Fourth selection should loop back to first professional after round advance');
});

test('queueService returns null when no active professionals', async () => {
  const client = makeFakeClient([]);
  const chosen = await selectNextProfessional(client, null);
  assert.strictEqual(chosen, null);
});
