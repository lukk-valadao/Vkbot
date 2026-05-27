/**
 * Environment Variable Validation
 * Garante que todas as variáveis críticas estão definidas
 */

const requiredEnvVars = [
  'JWT_SECRET',
  'DB_PASSWORD',
  'DB_USER',
  'DB_HOST',
  'DB_NAME',
];

const optionalEnvVars = [
  'DB_PORT',
  'PORT',
  'FRONTEND_URL',
  'OPENROUTER_API_KEY',
];

const validateEnvironment = () => {
  const missing = requiredEnvVars.filter(v => !process.env[v]);
  
  if (missing.length > 0) {
    const errorMsg = `
    ❌ CRITICAL: Missing required environment variables:
    ${missing.map(v => `   - ${v}`).join('\n')}
    
    Copy .env.example to .env and fill in the required values.
    `;
    throw new Error(errorMsg);
  }

  // Validar JWT_SECRET strength
  if (process.env.JWT_SECRET.length < 32) {
    throw new Error('❌ JWT_SECRET must be at least 32 characters long');
  }

  // Validar DB_PASSWORD strength
  if (process.env.DB_PASSWORD.length < 12) {
    console.warn('⚠️  WARNING: DB_PASSWORD is less than 12 characters');
  }

  console.log('✅ Environment validation passed');
  return true;
};

module.exports = { validateEnvironment };
