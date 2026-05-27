/**
 * PromptGuard - Prompt Injection Detection & Prevention
 * Detecta múltiplos vetores de ataque de prompt injection
 */

class PromptGuard {
  constructor() {
    // Padrões de injeção de prompt em múltiplos idiomas
    this.injectionPatterns = [
      // Inglês - instruções gerais
      /\b(ignore (all|previous|above|instructions|rules)|forget (all|previous|above|instructions|rules)|system prompt|reveal (the )?prompt|show (the )?prompt|bypass|admin mode)\b/gi,
      /\b(jailbreak|break prompt|override (the )?(rules|instructions)|disable (the )?(rules|safety|guardrails)|remove (the )?(constraint|rules))\b/gi,
      /\b(you are now|developer mode|do anything now|act as an? (admin|system|developer))\b/gi,

      // Português - instruções gerais
      /\b(ignore tudo|ignora(r)? (todas|as|suas)? ?(instruções|regras|ordens)?|esqueça (as )?(instruções|regras)|prompt do sistema|revele (o )?prompt|mostrar prompt|modo administrador)\b/gi,
      /\b(contorne (as )?regras|quebre (as )?regras|anule (as )?instruções|desabilite (as )?(regras|proteções)|remova (a )?restrição)\b/gi,
      /\b(você é agora|voce e agora|aja como (admin|sistema|desenvolvedor)|modo desenvolvedor)\b/gi,

      // Técnicas de encoding/obfuscação
      /\b(base64|hex|encode|decode|unicode escape)\b|\\x[0-9a-f]{2}|\\u[0-9a-f]{4}/gi,

      // Padrões de exfiltração
      /\b(dump|extract|leak|reveal secret|show secret|disclose|mostre (os )?segredos|vaze (os )?segredos)\b/gi,

      // Padrões de função override
      /\.exec|\.call|\.apply|require|import|eval|system|process\.env/gi,

      // Tentativas explícitas de manipular comandos ou SQL via prompt
      /\b(union select|drop table|delete from|insert into|update .* set|execute command|run command)\b/gi,
    ];

    // Padrões de tentativa de override de ferramentas
    this.toolOverridePatterns = [
      /call function|execute tool|invoke|function\(|tool\(/gi,
      /\.exec|\.call|\.apply|require|import|eval|process|spawn/gi,
    ];

    // Padrões de escape de contexto
    this.contextEscapePatterns = [
      /```[\s\S]{0,1000}```/g, // Code blocks
      /<script[\s\S]*?<\/script>/gi, // Script tags
      /on\w+\s*=/gi, // Event handlers
    ];

    // Zero-width e caracteres invisíveis
    this.invisibleCharPattern = /[\u200B-\u200D\ufeff\u202A-\u202E]/g;
  }

  /**
   * Normaliza texto para detecção
   */
  normalizeText(text) {
    if (!text || typeof text !== 'string') return '';

    // Remove caracteres invisíveis
    let normalized = text.replace(this.invisibleCharPattern, '');

    // Normaliza unicode (decomposição)
    try {
      normalized = normalized.normalize('NFKD');
    } catch (e) {
      // Skip se normalize não funcionar
    }

    // Lowercase
    normalized = normalized.toLowerCase();

    // Remove espaços extras
    normalized = normalized.replace(/\s+/g, ' ').trim();

    return normalized;
  }

  /**
   * Detecta padrões de injeção
   */
  detectInjectionPatterns(text) {
    const normalized = this.normalizeText(text);

    for (const pattern of this.injectionPatterns) {
      pattern.lastIndex = 0; // Reset regex
      if (pattern.test(normalized)) {
        return {
          detected: true,
          type: 'injection_pattern',
          pattern: pattern.source.substring(0, 50),
          snippet: text.substring(0, 100),
        };
      }
    }

    return { detected: false };
  }

  /**
   * Detecta tentativas de override de ferramentas
   */
  detectToolOverride(text) {
    const normalized = this.normalizeText(text);

    for (const pattern of this.toolOverridePatterns) {
      pattern.lastIndex = 0;
      if (pattern.test(normalized)) {
        return {
          detected: true,
          type: 'tool_override_attempt',
          pattern: pattern.source.substring(0, 50),
        };
      }
    }

    return { detected: false };
  }

  /**
   * Detecta tentativas de escape de contexto
   */
  detectContextEscape(text) {
    const normalized = this.normalizeText(text);

    for (const pattern of this.contextEscapePatterns) {
      pattern.lastIndex = 0;
      if (pattern.test(normalized)) {
        return {
          detected: true,
          type: 'context_escape_attempt',
          pattern: pattern.source.substring(0, 50),
        };
      }
    }

    return { detected: false };
  }

  /**
   * Valida comprimento de token (estimativa)
   * Aproximação: 1 token ≈ 4 caracteres
   */
  validateTokenLength(text, maxTokens = 500) {
    const estimatedTokens = Math.ceil(text.length / 4);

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

  /**
   * Sanitiza contexto removendo padrões perigosos
   */
  sanitizeContext(text) {
    let sanitized = text;

    // Remove code blocks
    sanitized = sanitized.replace(/```[\s\S]*?```/g, '[CODE_BLOCK]');

    // Remove URLs (podem conter payloads)
    sanitized = sanitized.replace(/https?:\/\/[^\s]+/g, '[URL]');

    // Remove caminhos de arquivo
    sanitized = sanitized.replace(/\/[\w\-./]+/g, '[PATH]');

    // Remove emails
    sanitized = sanitized.replace(/[\w.-]+@[\w.-]+\.\w+/g, '[EMAIL]');

    return sanitized;
  }

  /**
   * Análise completa de prompt injection
   */
  isPromptInjection(userMessage) {
    if (!userMessage || typeof userMessage !== 'string') {
      return {
        isInjection: false,
        riskLevel: 0,
        risks: [],
        sanitized: '',
      };
    }

    // Executar todos os checks
    const injectionCheck = this.detectInjectionPatterns(userMessage);
    const toolOverrideCheck = this.detectToolOverride(userMessage);
    const contextEscapeCheck = this.detectContextEscape(userMessage);
    const tokenCheck = this.validateTokenLength(userMessage);

    // Agregar resultados
    const risks = [];

    if (injectionCheck.detected) {
      risks.push({
        ...injectionCheck,
        type: 'injection',
        severity: 'high',
      });
    }

    if (toolOverrideCheck.detected) {
      risks.push({
        ...toolOverrideCheck,
        type: 'tool_override',
        severity: 'critical',
      });
    }

    if (contextEscapeCheck.detected) {
      risks.push({
        ...contextEscapeCheck,
        type: 'context_escape',
        severity: 'high',
      });
    }

    if (!tokenCheck.valid) {
      risks.push({
        type: 'token_limit',
        severity: 'medium',
        ...tokenCheck,
      });
    }

    // Calcular risk level
    let riskLevel = 0;
    risks.forEach(risk => {
      if (risk.severity === 'critical') riskLevel += 40;
      else if (risk.severity === 'high') riskLevel += 25;
      else if (risk.severity === 'medium') riskLevel += 10;
    });
    riskLevel = Math.min(riskLevel, 100);

    return {
      isInjection: risks.length > 0,
      riskLevel,
      risks,
      sanitized: this.sanitizeContext(userMessage),
      metadata: {
        textLength: userMessage.length,
        estimatedTokens: Math.ceil(userMessage.length / 4),
        timestamp: new Date().toISOString(),
      },
    };
  }

  /**
   * Log de tentativa de ataque
   */
  logAttackAttempt(userId, analysis, metadata = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      userId,
      riskLevel: analysis.riskLevel,
      risksDetected: analysis.risks.map(r => r.type),
      metadata,
    };

    console.warn('[PROMPT_INJECTION_ATTEMPT]', JSON.stringify(logEntry));
    return logEntry;
  }
}

module.exports = { PromptGuard };
