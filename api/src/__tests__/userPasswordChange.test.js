const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';

const { app, setPoolForTesting } = require('../server');

function createFakePool(initialHash) {
  const state = {
    passwordHash: initialHash,
    updatedHash: null,
    updateCalls: 0,
  };

  return {
    state,
    async query(sql, params) {
      if (sql.includes('SELECT id, name, role, password_hash FROM users')) {
        return {
          rowCount: 1,
          rows: [{ id: params[0], name: 'Manager Teste', role: 'manager', password_hash: state.passwordHash }],
        };
      }

      if (sql.includes('UPDATE users SET password_hash = $1')) {
        state.passwordHash = params[0];
        state.updatedHash = params[0];
        state.updateCalls += 1;
        return { rowCount: 1, rows: [] };
      }

      throw new Error(`Unexpected query: ${sql}`);
    },
  };
}

async function withServer(fn) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function buildAuthHeader() {
  const token = jwt.sign({ id: 'req-1', role: 'superadmin', name: 'Admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { Authorization: `Bearer ${token}` };
}

test('dashboard password change rejects missing current password', async () => {
  const pool = createFakePool(await bcrypt.hash('Atual123', 10));
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/users/user-1/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        newPassword: 'NovaSenha123',
        confirmPassword: 'NovaSenha123',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.code, 'INVALID_BODY');
    assert.equal(pool.state.updateCalls, 0);
  });
});

test('dashboard password change rejects incorrect current password', async () => {
  const pool = createFakePool(await bcrypt.hash('Atual123', 10));
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/users/user-1/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        currentPassword: 'Errada123',
        newPassword: 'NovaSenha123',
        confirmPassword: 'NovaSenha123',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.error, 'Senha atual incorreta.');
    assert.equal(pool.state.updateCalls, 0);
  });
});

test('dashboard password change rejects mismatched confirmation', async () => {
  const pool = createFakePool(await bcrypt.hash('Atual123', 10));
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/users/user-1/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        currentPassword: 'Atual123',
        newPassword: 'NovaSenha123',
        confirmPassword: 'OutraSenha123',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.error, 'A nova senha e a confirmação não conferem.');
    assert.equal(pool.state.updateCalls, 0);
  });
});

test('dashboard password change rejects weak password', async () => {
  const pool = createFakePool(await bcrypt.hash('Atual123', 10));
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/users/user-1/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        currentPassword: 'Atual123',
        newPassword: '12345678',
        confirmPassword: '12345678',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 400);
    assert.equal(payload.error, 'A nova senha precisa ter pelo menos 8 caracteres, contendo letras e números.');
    assert.equal(pool.state.updateCalls, 0);
  });
});

test('dashboard password change saves bcrypt hash when current password is valid', async () => {
  const pool = createFakePool(await bcrypt.hash('Atual123', 10));
  setPoolForTesting(pool);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/users/user-1/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeader(),
      },
      body: JSON.stringify({
        currentPassword: 'Atual123',
        newPassword: 'NovaSenha123',
        confirmPassword: 'NovaSenha123',
      }),
    });

    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.message, 'Senha alterada com sucesso.');
    assert.equal(pool.state.updateCalls, 1);
    assert.notEqual(pool.state.updatedHash, 'NovaSenha123');
    assert.equal(await bcrypt.compare('NovaSenha123', pool.state.updatedHash), true);
  });
});
