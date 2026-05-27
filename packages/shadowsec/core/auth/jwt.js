const { loadDependency } = require('../dependencies');

function loadJwt() {
  try {
    return loadDependency('jsonwebtoken');
  } catch (error) {
    throw new Error('ShadowSec JWT auth requires peer dependency "jsonwebtoken".');
  }
}

function createJwtAuth(options = {}) {
  const secret = options.secret || process.env.JWT_SECRET;
  const expiresIn = options.expiresIn || '8h';

  if (!secret || secret.length < 32) {
    throw new Error('ShadowSec JWT auth requires a JWT secret with at least 32 characters.');
  }

  const jwt = loadJwt();

  function sign(payload, signOptions = {}) {
    return jwt.sign(payload, secret, { expiresIn, ...signOptions });
  }

  function verify(token, verifyOptions = {}) {
    return jwt.verify(token, secret, verifyOptions);
  }

  function middleware(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: 'No token provided', code: 'NO_TOKEN' });
    }

    try {
      req.user = verify(token);
      return next();
    } catch (error) {
      const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      return res.status(403).json({ error: 'Invalid or expired token', code });
    }
  }

  return { sign, verify, middleware };
}

module.exports = { createJwtAuth };
