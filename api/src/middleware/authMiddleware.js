/**
 * JWT Authentication Middleware
 * Valida tokens JWT em requisições protegidas
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ 
      error: 'No token provided',
      code: 'NO_TOKEN',
    });
  }

  // Bearer token format
  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ 
      error: 'Invalid token format. Use: Authorization: Bearer <token>',
      code: 'INVALID_FORMAT',
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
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

// Optional: Refresh token endpoint
const refreshToken = (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ error: 'Token required' });
  }

  try {
    // Verify the token (allow expired)
    const decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true });

    // Check if token is not too old (e.g., more than 30 days)
    const issuedAt = decoded.iat;
    const daysSinceIssue = (Date.now() / 1000 - issuedAt) / (24 * 60 * 60);

    if (daysSinceIssue > 30) {
      return res.status(403).json({ 
        error: 'Token is too old to refresh',
        code: 'TOKEN_TOO_OLD',
      });
    }

    // Generate new token
    const newToken = jwt.sign(
      { username: decoded.username, role: decoded.role },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.json({ token: newToken });
  } catch (error) {
    return res.status(403).json({ 
      error: 'Invalid token',
      code: 'INVALID_TOKEN',
    });
  }
};

module.exports = { 
  verifyToken,
  refreshToken,
};
