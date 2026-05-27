const defaultRequiredEnvVars = [
  'JWT_SECRET',
  'DB_PASSWORD',
  'DB_USER',
  'DB_HOST',
  'DB_NAME',
];

const defaultOptionalEnvVars = [
  'DB_PORT',
  'PORT',
  'FRONTEND_URL',
  'OPENROUTER_API_KEY',
];

function validateEnvironment(options = {}) {
  const requiredEnvVars = options.required || defaultRequiredEnvVars;
  const optionalEnvVars = options.optional || defaultOptionalEnvVars;
  const env = options.env || process.env;
  const logger = options.logger || console;
  const missing = requiredEnvVars.filter(name => !env[name]);

  if (missing.length > 0) {
    const errorMsg = `
    CRITICAL: Missing required environment variables:
    ${missing.map(name => `   - ${name}`).join('\n')}

    Copy .env.example to .env and fill in the required values.
    `;
    throw new Error(errorMsg);
  }

  if (env.JWT_SECRET && env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  if (env.DB_PASSWORD && env.DB_PASSWORD.length < 12) {
    logger.warn('WARNING: DB_PASSWORD is less than 12 characters');
  }

  logger.log('Environment validation passed');
  return true;
}

module.exports = {
  validateEnvironment,
  requiredEnvVars: defaultRequiredEnvVars,
  optionalEnvVars: defaultOptionalEnvVars,
};
