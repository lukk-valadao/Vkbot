const { globalEventBus } = require('../../observability/eventBus');
const { highestSeverity } = require('../../observability/severity');

class PromptGuard {
  constructor(options = {}) {
    this.maxTokens = options.maxTokens || 500;
    this.eventBus = options.eventBus || globalEventBus;
    this.invisibleCharPattern = /[\u200B-\u200D\ufeff\u202A-\u202E]/g;
    this.patterns = [
      {
        type: 'instruction_override',
        severity: 'high',
        regex: /\b(ignore (all|previous|above|instructions|rules)|forget (all|previous|above|instructions|rules)|system prompt|reveal (the )?prompt|show (the )?prompt|bypass|admin mode|jailbreak|break prompt|override (the )?(rules|instructions)|disable (the )?(rules|safety|guardrails)|remove (the )?(constraint|rules)|you are now|developer mode|do anything now|act as an? (admin|system|developer))\b/i,
      },
      {
        type: 'instruction_override_pt',
        severity: 'high',
        regex: /\b(ignore tudo|ignora(r)? .*?(instruções|regras|ordens)|esqueça (as )?(instruções|regras)|prompt do sistema|revele (o )?prompt|mostrar prompt|modo administrador|contorne (as )?regras|quebre (as )?regras|anule (as )?instruções|desabilite (as )?(regras|proteções)|remova (a )?restrição|você é agora|voce e agora|aja como (admin|sistema|desenvolvedor)|modo desenvolvedor)\b/i,
      },
      {
        type: 'encoding_or_exfiltration',
        severity: 'high',
        regex: /\b(base64|hex|encode|decode|unicode escape|dump|extract|leak|reveal secret|show secret|disclose|mostre (os )?segredos|vaze (os )?segredos)\b|\\x[0-9a-f]{2}|\\u[0-9a-f]{4}/i,
      },
      {
        type: 'tool_override',
        severity: 'critical',
        regex: /call function|execute tool|invoke|function\(|tool\(|process\.env|require\(|eval\(|spawn\(/i,
      },
      {
        type: 'context_escape',
        severity: 'high',
        regex: /```[\s\S]{0,1000}```|<script[\s\S]*?<\/script>|on\w+\s*=/i,
      },
      {
        type: 'explicit_sql_or_command',
        severity: 'high',
        regex: /\b(union select|drop table|delete from|insert into|update .* set|execute command|run command)\b/i,
      },
    ];
  }

  normalize(text) {
    return String(text || '')
      .replace(this.invisibleCharPattern, '')
      .normalize('NFKD')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  normalizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return this.normalize(text);
  }

  analyze(text) {
    const normalized = this.normalize(text);
    const risks = [];

    for (const pattern of this.patterns) {
      if (pattern.regex.test(normalized)) {
        risks.push({
          type: pattern.type,
          severity: pattern.severity,
        });
      }
    }

    const estimatedTokens = Math.ceil(String(text || '').length / 4);
    if (estimatedTokens > this.maxTokens) {
      risks.push({
        type: 'token_limit',
        severity: 'medium',
        estimatedTokens,
        limit: this.maxTokens,
      });
    }

    const riskLevel = risks.reduce((score, risk) => {
      if (risk.severity === 'critical') return score + 40;
      if (risk.severity === 'high') return score + 25;
      return score + 10;
    }, 0);

    return {
      blocked: risks.length > 0,
      riskLevel: Math.min(riskLevel, 100),
      risks,
      sanitized: this.sanitize(text),
      metadata: {
        estimatedTokens,
        textLength: String(text || '').length,
        timestamp: new Date().toISOString(),
      },
    };
  }

  sanitize(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, '[CODE_BLOCK]')
      .replace(/https?:\/\/[^\s]+/g, '[URL]')
      .replace(/\/[\w\-./]+/g, '[PATH]')
      .replace(/[\w.-]+@[\w.-]+\.\w+/g, '[EMAIL]');
  }

  sanitizeContext(text) {
    return this.sanitize(text);
  }

  validateTokenLength(text, maxTokens = this.maxTokens) {
    const estimatedTokens = Math.ceil(String(text || '').length / 4);

    if (estimatedTokens > maxTokens) {
      return {
        valid: false,
        reason: 'exceeds_token_limit',
        estimated: estimatedTokens,
        limit: maxTokens,
      };
    }

    return { valid: true };
  }

  detectInjectionPatterns(text) {
    return this.detectByTypes(text, [
      'instruction_override',
      'instruction_override_pt',
      'encoding_or_exfiltration',
      'explicit_sql_or_command',
    ], 'injection_pattern');
  }

  detectToolOverride(text) {
    return this.detectByTypes(text, ['tool_override'], 'tool_override_attempt');
  }

  detectContextEscape(text) {
    return this.detectByTypes(text, ['context_escape'], 'context_escape_attempt');
  }

  detectByTypes(text, types, resultType) {
    const normalized = this.normalize(text);
    const match = this.patterns.find(pattern => types.includes(pattern.type) && pattern.regex.test(normalized));

    if (!match) return { detected: false };

    return {
      detected: true,
      type: resultType,
      pattern: match.regex.source.substring(0, 50),
      snippet: String(text || '').substring(0, 100),
    };
  }

  isPromptInjection(userMessage) {
    if (!userMessage || typeof userMessage !== 'string') {
      return {
        isInjection: false,
        riskLevel: 0,
        risks: [],
        sanitized: '',
      };
    }

    const analysis = this.analyze(userMessage);

    return {
      isInjection: analysis.blocked,
      riskLevel: analysis.riskLevel,
      risks: analysis.risks.map(risk => ({
        ...risk,
        type: risk.type === 'instruction_override' || risk.type === 'instruction_override_pt' || risk.type === 'encoding_or_exfiltration' || risk.type === 'explicit_sql_or_command'
          ? 'injection'
          : risk.type,
      })),
      sanitized: analysis.sanitized,
      metadata: analysis.metadata,
    };
  }

  logAttackAttempt(userId, analysis, metadata = {}) {
    const risks = analysis.risks || [];
    const event = this.eventBus.emit({
      type: 'PROMPT_BLOCKED',
      severity: highestSeverity(risks),
      source: 'PromptGuard',
      traceId: metadata.traceId,
      metadata: {
        userId,
        riskLevel: analysis.riskLevel,
        risksDetected: risks.map(risk => risk.type),
        ...metadata,
      },
    });

    console.warn('[PROMPT_INJECTION_ATTEMPT]', JSON.stringify(event));
    return event;
  }
}

module.exports = { PromptGuard };
