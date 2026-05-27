const { createValidator } = require('../core/validation/validator');

const validator = createValidator();

const validateQuery = schema => (req, res, next) => {
  const middleware = validator.query(schema);
  return middleware(req, res, next);
};

const validateBody = schema => (req, res, next) => {
  const middleware = validator.body(schema);
  return middleware(req, res, next);
};

const validateParams = schema => (req, res, next) => {
  const middleware = validator.params(schema);
  return middleware(req, res, next);
};

module.exports = {
  validateQuery,
  validateBody,
  validateParams,
  formatZodErrors: validator.formatIssues,
};
