/**
 * Zod Validation Middleware
 * Valida query params, body, e URL params
 */

const validateQuery = (schema) => {
  return (req, res, next) => {
    try {
      req.validatedQuery = schema.parse(req.query);
      req.query = req.validatedQuery;
      next();
    } catch (error) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        code: 'INVALID_QUERY',
        details: formatZodErrors(error),
      });
    }
  };
};

const formatZodErrors = (error) => {
  const issues = error.errors || error.issues || [];
  return issues.map(e => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
  }));
};

const validateBody = (schema) => {
  return (req, res, next) => {
    try {
      req.validatedBody = schema.parse(req.body);
      req.body = req.validatedBody;
      next();
    } catch (error) {
      return res.status(400).json({
        error: 'Invalid request body',
        code: 'INVALID_BODY',
        details: formatZodErrors(error),
      });
    }
  };
};

const validateParams = (schema) => {
  return (req, res, next) => {
    try {
      req.validatedParams = schema.parse(req.params);
      req.params = req.validatedParams;
      next();
    } catch (error) {
      return res.status(400).json({
        error: 'Invalid URL parameters',
        code: 'INVALID_PARAMS',
        details: formatZodErrors(error),
      });
    }
  };
};

module.exports = { 
  validateQuery, 
  validateBody, 
  validateParams,
};
