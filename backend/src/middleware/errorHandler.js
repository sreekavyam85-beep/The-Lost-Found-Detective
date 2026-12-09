export function errorHandler(err, req, res, _next) {
  if (req && !req.readableEnded) {
    req.resume();
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded image exceeds 5MB size limit.' });
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ error: 'Maximum 4 images allowed per report.' });
  }

  const statusCode = err.statusCode || 500;
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
    ? 'Internal server error.'
    : err.message || 'Unexpected error.';

  if (statusCode >= 500) {
    console.error('[API Error]', err);
  }

  res.status(statusCode).json({
    error: message,
    code: err.code || undefined
  });
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'API route not found.' });
}
