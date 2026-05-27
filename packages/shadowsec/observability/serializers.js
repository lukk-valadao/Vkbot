const crypto = require('crypto');
const { sanitize } = require('./redaction');
const { normalizeSeverity } = require('./severity');

function createTraceId(prefix = 'shs') {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function serializeEvent(input = {}) {
  const now = new Date();

  return {
    id: input.id || crypto.randomUUID(),
    type: String(input.type || 'SECURITY_EVENT'),
    severity: normalizeSeverity(input.severity),
    source: String(input.source || 'ShadowSec'),
    traceId: input.traceId || createTraceId(),
    timestamp: input.timestamp || now.toISOString(),
    metadata: sanitize(input.metadata || {}),
  };
}

module.exports = {
  createTraceId,
  serializeEvent,
};
