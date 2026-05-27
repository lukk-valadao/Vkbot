function createFrontendSecurityHooks() {
  return {
    sanitizeDisplayText(value) {
      return String(value || '');
    },
    getSecurityHeaders() {
      return {};
    },
  };
}

module.exports = {
  createFrontendSecurityHooks,
};
