const { AuditLogger } = require('../core/audit/auditLogger');

function createIncidentLogger(options = {}) {
  const audit = options.audit || new AuditLogger({
    service: options.service || 'shadowsec-incident',
    sink: options.sink,
  });

  return {
    logIncident(type, payload = {}) {
      return audit.security(type, {
        severity: payload.severity || 'high',
        ...payload,
      });
    },
    logRuntimeEvent(type, payload = {}) {
      return audit.event(type, payload);
    },
  };
}

function createSecurityReport(events = []) {
  return {
    generatedAt: new Date().toISOString(),
    totalEvents: events.length,
    events,
  };
}

module.exports = {
  AuditLogger,
  createIncidentLogger,
  createSecurityReport,
};
