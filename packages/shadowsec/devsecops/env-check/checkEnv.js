#!/usr/bin/env node

const required = [
  'JWT_SECRET',
  'DB_PASSWORD',
  'SESSION_ENCRYPTION_KEY',
];

function checkEnv(env = process.env) {
  const missing = required.filter(name => !env[name]);
  const weak = [];

  if (env.JWT_SECRET && env.JWT_SECRET.length < 32) weak.push('JWT_SECRET');
  if (env.DB_PASSWORD && env.DB_PASSWORD.length < 12) weak.push('DB_PASSWORD');
  if (env.SESSION_ENCRYPTION_KEY && !/^[a-fA-F0-9]{64}$/.test(env.SESSION_ENCRYPTION_KEY)) {
    weak.push('SESSION_ENCRYPTION_KEY');
  }

  return {
    ok: missing.length === 0 && weak.length === 0,
    missing,
    weak,
  };
}

if (require.main === module) {
  const result = checkEnv();
  if (!result.ok) {
    console.error('[shadowsec:env-check]', JSON.stringify(result, null, 2));
    process.exit(1);
  }
  console.log('[shadowsec:env-check] ok');
}

module.exports = { checkEnv };
