'use strict';
/**
 * express-validator result handler.
 *
 * Use after a chain of `body()` / `param()` / `query()` validators in a route.
 * On validation failure it responds 400 with a flat `details` array; otherwise
 * it hands off to the next middleware / controller.
 */
const { validationResult } = require('express-validator');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  return next();
}

module.exports = validate;
