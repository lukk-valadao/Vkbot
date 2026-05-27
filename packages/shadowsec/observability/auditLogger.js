const { globalEventBus } = require('./eventBus');

class ShadowSecAuditLogger {
  constructor(options = {}) {
    this.bus = options.bus || globalEventBus;
    this.source = options.source || 'ShadowSec';
  }

  event(type, payload = {}) {
    return this.bus.emit({
      type,
      severity: payload.severity || 'low',
      source: payload.source || this.source,
      traceId: payload.traceId,
      metadata: payload.metadata || payload,
    });
  }

  security(type, payload = {}) {
    return this.bus.emit({
      type,
      severity: payload.severity || 'medium',
      source: payload.source || this.source,
      traceId: payload.traceId,
      metadata: payload.metadata || payload,
    });
  }
}

module.exports = {
  ShadowSecAuditLogger,
};
