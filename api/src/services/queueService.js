// DB-backed round-robin queue for 'Tanto faz' assignments with Load Balancing support
async function selectNextProfessional(client, companyId = null, appointmentDate = null) {
  // Lock meta row to serialize selection
  const metaRes = await client.query('SELECT current_round FROM tanto_faz_meta WHERE id = 1 FOR UPDATE');
  let currentRound = metaRes.rowCount > 0 ? Number(metaRes.rows[0].current_round) : 1;

  const profsRes = companyId
    ? await client.query('SELECT id, name FROM professionals WHERE active = true AND company_id = $1 ORDER BY name ASC', [companyId])
    : await client.query('SELECT id, name FROM professionals WHERE active = true ORDER BY name ASC');

  const active = profsRes.rows.map(r => ({ id: r.id, name: r.name }));
  if (active.length === 0) return null;

  const assignedRes = companyId
    ? await client.query('SELECT professional_id FROM tanto_faz_assignments WHERE round = $1 AND company_id = $2', [currentRound, companyId])
    : await client.query('SELECT professional_id FROM tanto_faz_assignments WHERE round = $1 AND company_id IS NULL', [currentRound]);
  const assigned = new Set(assignedRes.rows.map(r => r.professional_id));

  let available = active.filter(p => !assigned.has(p.id));
  if (available.length === 0) {
    currentRound += 1;
    await client.query('UPDATE tanto_faz_meta SET current_round = $1 WHERE id = 1', [currentRound]);
    available = active.slice();
  }

  let chosen = null;

  // Se a data do agendamento for fornecida, aplica a regra contábil justa de menor carga.
  if (appointmentDate) {
    // 1. Contar atendimentos ativos de hoje por barbeiro no banco de dados
    const countsRes = await client.query(`
      SELECT 
        professional_id, 
        COUNT(*)::int as count 
      FROM appointments 
      WHERE appointment_date = $1 
        AND status IN ('scheduled', 'confirmed', 'completed', 'waiting', 'calling', 'in_progress')
      GROUP BY professional_id
    `, [appointmentDate]);
    
    const loadMap = new Map(countsRes.rows.map(r => [r.professional_id, r.count]));
    
    // Anexa as cargas a cada barbeiro elegível
    const candidates = available.map(p => ({
      ...p,
      load: loadMap.get(p.id) || 0
    }));
    
    // Filtra pela menor carga
    const minLoad = Math.min(...candidates.map(c => c.load));
    const tied = candidates.filter(c => c.load === minLoad);
    
    // O escolhido é o barbeiro de menor carga. Em caso de empate, usa a ordem da fila (round-robin)
    chosen = tied[0] || null;
  } else {
    // Se nenhuma data for informada (testes), segue o round-robin clássico
    chosen = available[0] || null;
  }

  if (!chosen) return null;

  await client.query('INSERT INTO tanto_faz_assignments (round, professional_id, company_id) VALUES ($1, $2, $3)', [currentRound, chosen.id, companyId]);
  return { id: chosen.id, name: chosen.name, round: currentRound };
}

module.exports = { selectNextProfessional };
