import rateLimit from 'express-rate-limit';

const isTest = () => process.env.NODE_ENV === 'test';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skip: isTest,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes.' }
});

export const aiWriteLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  skip: isTest,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit reached for report/verification submissions. Please wait a few minutes.' }
});
