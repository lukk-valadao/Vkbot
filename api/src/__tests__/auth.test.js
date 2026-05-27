const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';

const { verifyToken } = require('../middleware/authMiddleware');

function mockResponse() {
  return {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.payload = data;
      return this;
    },
  };
}

test('verifyToken accepts valid bearer JWT', () => {
  const token = jwt.sign({ username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '8h' });
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = mockResponse();
  let nextCalled = false;

  verifyToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.username, 'admin');
});

test('verifyToken rejects missing token', () => {
  const req = { headers: {} };
  const res = mockResponse();

  verifyToken(req, res, () => {});

  assert.equal(res.statusCode, 401);
  assert.equal(res.payload.code, 'NO_TOKEN');
});

test('verifyToken rejects invalid token', () => {
  const req = { headers: { authorization: 'Bearer invalid' } };
  const res = mockResponse();

  verifyToken(req, res, () => {});

  assert.equal(res.statusCode, 403);
  assert.equal(res.payload.code, 'INVALID_TOKEN');
});
