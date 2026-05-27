const { createShadowSec } = require('./core/config/createShadowSec');
const { createJwtAuth } = require('./core/auth/jwt');
const { createValidator } = require('./core/validation/validator');
const { Aes256Gcm } = require('./core/encryption/aes256gcm');
const { SessionEncryption } = require('./encryption/sessionEncryption');
const { AuditLogger } = require('./core/audit/auditLogger');
const { PromptGuard } = require('./runtime/promptguard/promptGuard');
const { createExpressSecurity } = require('./integrations/express');
const validation = require('./validation');
const middleware = require('./middleware');
const runtime = require('./runtime');
const encryption = require('./encryption');
const observability = require('./observability');
const audit = require('./audit');
const adapters = require('./adapters');
const config = require('./config');
const policies = require('./policies');

module.exports = {
  createShadowSec,
  createJwtAuth,
  createValidator,
  Aes256Gcm,
  SessionEncryption,
  AuditLogger,
  PromptGuard,
  createExpressSecurity,
  validation,
  middleware,
  runtime,
  encryption,
  observability,
  audit,
  adapters,
  config,
  policies,
};
