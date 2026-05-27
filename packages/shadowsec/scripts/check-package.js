const fs = require('fs');
const path = require('path');

const required = [
  'index.js',
  'README.md',
  'CHANGELOG.md',
  'core/auth/jwt.js',
  'core/dependencies.js',
  'core/validation/validator.js',
  'core/encryption/aes256gcm.js',
  'core/audit/auditLogger.js',
  'middleware/authMiddleware.js',
  'middleware/validationMiddleware.js',
  'validation/schemas.js',
  'encryption/sessionEncryption.js',
  'config/envValidation.js',
  'observability/index.js',
  'observability/eventBus.js',
  'observability/eventStore.js',
  'observability/serializers.js',
  'observability/redaction.js',
  'observability/severity.js',
  'observability/auditLogger.js',
  'audit/index.js',
  'adapters/express/index.js',
  'adapters/whatsapp/index.js',
  'runtime/promptguard/promptGuard.js',
  'integrations/express/index.js',
  'policies/default.json',
  'docs/architecture.md',
  'knowledge/sec/README.md',
  'knowledge/agent/security-auditor-antigravity/scripts/security-audit.js',
];

const missing = required.filter(file => !fs.existsSync(path.join(__dirname, '..', file)));

if (missing.length > 0) {
  console.error('ShadowSec package check failed. Missing files:');
  for (const file of missing) console.error(`- ${file}`);
  process.exit(1);
}

console.log('ShadowSec package check passed.');
