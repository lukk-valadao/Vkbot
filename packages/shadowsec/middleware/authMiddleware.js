const { loadDependency } = require('../core/dependencies');
const jwt = loadDependency('jsonwebtoken');

function resolveSecret(secret = process.env.JWT_SECRET) {
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is required');
  }

  return secret;
}

function createAuthMiddleware(options = {}) {
  const secret = resolveSecret(options.secret);
  const expiresIn = options.expiresIn || '8h';
  const maxRefreshAgeDays = options.maxRefreshAgeDays || 30;

  const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        error: 'No token provided',
        code: 'NO_TOKEN',
      });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        error: 'Invalid token format. Use: Authorization: Bearer <token>',
        code: 'INVALID_FORMAT',
      });
    }

    try {
      const decoded = jwt.verify(token, secret);
      req.user = decoded;
      return next();
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return res.status(403).json({
          error: 'Token expired',
          code: 'TOKEN_EXPIRED',
          expiredAt: error.expiredAt,
        });
      }

      if (error.name === 'JsonWebTokenError') {
        return res.status(403).json({
          error: 'Invalid token',
          code: 'INVALID_TOKEN',
        });
      }

      return res.status(403).json({
        error: 'Token verification failed',
        code: 'VERIFICATION_FAILED',
      });
    }
  };

  const refreshToken = (req, res) => {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Token required' });
    }

    try {
      const decoded = jwt.verify(token, secret, { ignoreExpiration: true });
      const issuedAt = decoded.iat;
      const daysSinceIssue = (Date.now() / 1000 - issuedAt) / (24 * 60 * 60);

      if (daysSinceIssue > maxRefreshAgeDays) {
        return res.status(403).json({
          error: 'Token is too old to refresh',
          code: 'TOKEN_TOO_OLD',
        });
      }

      const newToken = jwt.sign(
        { username: decoded.username, role: decoded.role },
        secret,
        { expiresIn }
      );

      return res.json({ token: newToken });
    } catch (error) {
      return res.status(403).json({
        error: 'Invalid token',
        code: 'INVALID_TOKEN',
      });
    }
  };

  return { verifyToken, refreshToken };
}

module.exports = {
  createAuthMiddleware,
  verifyToken(req, res, next) {
    return createAuthMiddleware().verifyToken(req, res, next);
  },
  refreshToken(req, res) {
    return createAuthMiddleware().refreshToken(req, res);
  },
};
