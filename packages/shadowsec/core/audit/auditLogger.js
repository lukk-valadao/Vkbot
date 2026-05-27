class AuditLogger {
  constructor(options = {}) {
    this.sink = options.sink || console;
    this.service = options.service || 'shadowsec';
  }

  event(type, payload = {}) {
    const entry = {
      service: this.service,
      type,
      timestamp: new Date().toISOString(),
      ...payload,
    };

    this.sink.info?.(`[SHADOWSEC_AUDIT] ${JSON.stringify(entry)}`);
    return entry;
  }

  security(type, payload = {}) {
    const entry = {
      service: this.service,
      type,
      severity: payload.severity || 'medium',
      timestamp: new Date().toISOString(),
      ...payload,
    };

    this.sink.warn?.(`[SHADOWSEC_SECURITY] ${JSON.stringify(entry)}`);
    return entry;
  }
}

module.exports = { AuditLogger };
