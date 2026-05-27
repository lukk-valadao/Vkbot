const path = require('path');

function loadDependency(name) {
  const candidates = [
    name,
    path.join(__dirname, '..', '..', '..', 'api', 'node_modules', name),
    path.join(__dirname, '..', '..', '..', 'bot', 'node_modules', name),
    // When running inside the API container the host app's modules are installed
    // under /app/node_modules; include that path as a candidate so `require(name)`
    // can resolve dependencies installed by the host application.
    path.join('/', 'app', 'node_modules', name),
  ];

  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') {
        throw error;
      }
    }
  }

  throw new Error(`ShadowSec requires dependency "${name}" to be installed by the host application.`);
}

module.exports = { loadDependency };
