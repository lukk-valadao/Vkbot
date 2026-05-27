function formatIssues(error) {
  return (error.errors || error.issues || []).map(issue => ({
    field: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

function createValidator() {
  function parse(schema, payload) {
    return schema.parse(payload);
  }

  function body(schema) {
    return (req, res, next) => {
      try {
        req.validatedBody = parse(schema, req.body);
        req.body = req.validatedBody;
        return next();
      } catch (error) {
        return res.status(400).json({
          error: 'Invalid request body',
          code: 'INVALID_BODY',
          details: formatIssues(error),
        });
      }
    };
  }

  function query(schema) {
    return (req, res, next) => {
      try {
        req.validatedQuery = parse(schema, req.query);
        req.query = req.validatedQuery;
        return next();
      } catch (error) {
        return res.status(400).json({
          error: 'Invalid query parameters',
          code: 'INVALID_QUERY',
          details: formatIssues(error),
        });
      }
    };
  }

  function params(schema) {
    return (req, res, next) => {
      try {
        req.validatedParams = parse(schema, req.params);
        req.params = req.validatedParams;
        return next();
      } catch (error) {
        return res.status(400).json({
          error: 'Invalid URL parameters',
          code: 'INVALID_PARAMS',
          details: formatIssues(error),
        });
      }
    };
  }

  return { parse, body, query, params, formatIssues };
}

module.exports = { createValidator, formatIssues };
