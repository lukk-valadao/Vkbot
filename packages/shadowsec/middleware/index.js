const auth = require('./authMiddleware');
const validation = require('./validationMiddleware');

module.exports = {
  ...auth,
  ...validation,
};
