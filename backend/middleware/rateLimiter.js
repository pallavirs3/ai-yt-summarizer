const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

// Create a store to track requests by user ID
const userLimits = new Map();

// Clear the store every hour
setInterval(() => {
  logger.info('Clearing rate limit counters');
  userLimits.clear();
}, 60 * 60 * 1000); // 1 hour

// Custom rate limiter middleware that tracks by user ID
const summaryRateLimiter = (req, res, next) => {
  // Get user ID from authenticated request
  const userId = req.user ? req.user.id : req.ip;
  
  // Initialize or increment user's request count
  const currentCount = userLimits.get(userId) || 0;
  
  // Check if user has exceeded limit (20 requests per hour)
  if (currentCount >= 20) {
    logger.warn(`Rate limit exceeded for user ${userId}`);
    return res.status(429).json({ 
      error: 'Rate limit exceeded. You can only request 20 summaries per hour.' 
    });
  }
  
  // Increment the counter
  userLimits.set(userId, currentCount + 1);
  
  // Add remaining requests to response headers
  res.set('X-RateLimit-Limit', '20');
  res.set('X-RateLimit-Remaining', (20 - (currentCount + 1)).toString());
  
  next();
};

module.exports = summaryRateLimiter;