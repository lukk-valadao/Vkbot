const schemas = require('./schemas');
const validator = require('../core/validation/validator');

module.exports = {
  ...schemas,
  ...validator,
};
