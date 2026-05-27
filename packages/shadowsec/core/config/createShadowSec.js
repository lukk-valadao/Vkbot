const defaultPolicy = require('../../policies/default.json');

function mergePolicy(base, override = {}) {
  return {
    ...base,
    ...override,
    auth: { ...base.auth, ...override.auth },
    validation: { ...base.validation, ...override.validation },
    promptguard: { ...base.promptguard, ...override.promptguard },
    audit: { ...base.audit, ...override.audit },
  };
}

function createShadowSec(options = {}) {
  const policy = mergePolicy(defaultPolicy, options.policy || {});

  return {
    name: options.name || 'shadowsec',
    mode: options.mode || policy.mode || 'default',
    policy,
    metadata: {
      version: '0.1.0-pilot',
      createdAt: new Date().toISOString(),
    },
  };
}

module.exports = { createShadowSec, mergePolicy };
