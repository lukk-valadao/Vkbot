class MemoryEventStore {
  constructor(options = {}) {
    this.limit = options.limit || 1000;
    this.events = [];
  }

  async append(event) {
    this.events.unshift(event);
    if (this.events.length > this.limit) {
      this.events.pop();
    }
    return event;
  }

  async list(options = {}) {
    const limit = Math.min(options.limit || 100, this.limit);
    return this.events.slice(0, limit);
  }

  async summary() {
    return summarizeEvents(this.events);
  }
}

function createPostgresEventStore(pool) {
  return {
    async append(event) {
      await pool.query(
        `INSERT INTO security_events (id, type, severity, source, trace_id, created_at, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          event.id,
          event.type,
          event.severity,
          event.source,
          event.traceId,
          event.timestamp,
          JSON.stringify(event.metadata || {}),
        ]
      );
      return event;
    },

    async list(options = {}) {
      const limit = Math.min(Math.max(parseInt(options.limit, 10) || 100, 1), 500);
      const result = await pool.query(
        `SELECT id, type, severity, source, trace_id AS "traceId", created_at AS timestamp, metadata
         FROM security_events
         ORDER BY created_at DESC
         LIMIT $1`,
        [limit]
      );
      return result.rows;
    },

    async summary() {
      const [total, severity, recent] = await Promise.all([
        pool.query('SELECT COUNT(*)::int AS count FROM security_events'),
        pool.query('SELECT severity, COUNT(*)::int AS count FROM security_events GROUP BY severity'),
        pool.query(`SELECT COUNT(*)::int AS count FROM security_events WHERE created_at >= NOW() - INTERVAL '24 hours'`),
      ]);

      return {
        total: total.rows[0]?.count || 0,
        last24h: recent.rows[0]?.count || 0,
        bySeverity: Object.fromEntries(severity.rows.map(row => [row.severity, row.count])),
      };
    },
  };
}

function summarizeEvents(events = []) {
  return {
    total: events.length,
    last24h: events.filter(event => Date.now() - new Date(event.timestamp).getTime() <= 24 * 60 * 60 * 1000).length,
    bySeverity: events.reduce((acc, event) => {
      acc[event.severity] = (acc[event.severity] || 0) + 1;
      return acc;
    }, {}),
  };
}

module.exports = {
  MemoryEventStore,
  createPostgresEventStore,
  summarizeEvents,
};
