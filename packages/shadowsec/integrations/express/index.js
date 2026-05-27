const { AuditLogger } = require('../../core/audit/auditLogger');
const { createJwtAuth } = require('../../core/auth/jwt');
const { PromptGuard } = require('../../runtime/promptguard/promptGuard');

function createExpressSecurity(options = {}) {
  const audit = options.audit || new AuditLogger({ service: options.service || 'express' });
  const promptGuard = options.promptGuard || new PromptGuard(options.promptguard);
  const auth = options.auth === false ? null : createJwtAuth(options.auth || {});

  function requestAudit(req, res, next) {
    req.shadowsec = {
      traceId: req.headers['x-request-id'] || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    };
    audit.event('http_request', {
      traceId: req.shadowsec.traceId,
      method: req.method,
      path: req.path,
      ip: req.ip,
    });
    return next();
  }

  function promptGuardMiddleware(field = 'message') {
    return (req, res, next) => {
      const value = req.body?.[field];
      if (!value) return next();

      const analysis = promptGuard.analyze(value);
      req.shadowsec = { ...(req.shadowsec || {}), promptAnalysis: analysis };

      if (analysis.blocked && analysis.riskLevel >= 25) {
        audit.security('prompt_injection_blocked', {
          traceId: req.shadowsec.traceId,
          riskLevel: analysis.riskLevel,
          risks: analysis.risks,
        });
        return res.status(400).json({ error: 'Prompt rejected by security policy', code: 'PROMPT_BLOCKED' });
      }

      return next();
    };
  }

  return {
    audit,
    auth,
    requestAudit,
    promptGuard: promptGuardMiddleware,
  };
}

module.exports = { createExpressSecurity };
