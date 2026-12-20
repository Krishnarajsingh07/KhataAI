// Central error handling middleware.
//
// Responsibilities:
//  - Normalise framework/driver errors into clean client-facing messages.
//  - Log every 5xx so failures are observable in the host's log stream.
//  - Never leak internal details (stack traces, DB errors) in production.
const errorHandler = (err, req, res, next) => {
  // If a response (or partial response) was already sent, writing headers
  // again would throw "Cannot set headers after they are sent" — delegate to
  // Express's default handler instead.
  if (res.headersSent) return next(err);

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Internal Server Error';

  // Mongoose validation failure → 400 with the individual field messages.
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message =
      Object.values(err.errors || {})
        .map((e) => e.message)
        .join(', ') || 'Validation failed';
  } else if (err.name === 'CastError') {
    // Bad ObjectId / wrong type in a query param or body.
    statusCode = 400;
    message = `Invalid ${err.path || 'value'}.`;
  } else if (err.code === 11000) {
    // Unique index violation.
    statusCode = 409;
    message = 'A record with these details already exists.';
  }

  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl} -> ${statusCode}: ${err.message}`);
    if (!isProd && err.stack) console.error(err.stack);
  }

  res.status(statusCode).json({
    success: false,
    // Server errors are reported generically in production so internal details
    // (DB errors, file paths) never reach the client.
    message: isProd && statusCode >= 500 ? 'Internal Server Error' : message,
    ...(isProd ? {} : { stack: err.stack }),
  });
};

module.exports = errorHandler;
