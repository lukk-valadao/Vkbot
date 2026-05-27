const sensitiveKeyPattern = /(authorization|cookie|token|secret|password|passwd|session|jwt|api[_-]?key|credential)/i;

function redactValue(value) {
  if (value == null) return value;
  if (typeof value === 'string' && value.length > 160) {
    return `${value.slice(0, 80)}...[TRUNCATED]`;
  }
  return value;
}

function sanitize(value, seen = new WeakSet()) {
  if (Array.isArray(value)) {
    return value.map(item => sanitize(item, seen));
  }

  if (!value || typeof value !== 'object') {
    return redactValue(value);
  }

  if (seen.has(value)) {
    return '[CIRCULAR]';
  }
  seen.add(value);

  return Object.fromEntries(
    Object.entries(value).map(([key, entryValue]) => {
      if (sensitiveKeyPattern.test(key)) {
        return [key, '[REDACTED]'];
      }

      return [key, sanitize(entryValue, seen)];
    })
  );
}

module.exports = {
  sanitize,
  sensitiveKeyPattern,
};
