/**
 * Distributed Rate Limiter Middleware
 * 
 * Features:
 * - Supports Token Bucket and Sliding Window algorithms
 * - Configurable per-endpoint and per-user-tier limits
 * - Works across multiple servers via Redis
 * - Handles burst traffic (Token Bucket)
 * - Returns proper HTTP 429 with Retry-After header
 * - Clean abstraction with strategy pattern
 */

const tokenBucket = require("./algorithms/tokenBucket");
const slidingWindow = require("./algorithms/slidingWindow");
const { getConfig, config } = require("./config/rateLimitConfig");

// Algorithm strategy map
const algorithms = {
  tokenBucket,
  slidingWindow,
};

/**
 * Extract identifier from request (IP or User ID)
 * @param {object} req - Express request object
 * @returns {string} Identifier for rate limiting
 */
const getIdentifier = (req) => {
  // Prefer user ID if authenticated, fallback to IP
  const userId = req.user?.id || req.headers["x-user-id"];
  const ip = req.ip || req.headers["x-forwarded-for"] || req.connection.remoteAddress;
  
  return userId ? `user:${userId}` : `ip:${ip}`;
};

/**
 * Get user tier from request
 * @param {object} req - Express request object
 * @returns {string} User tier (premium, standard, free)
 */
const getUserTier = (req) => {
  return req.user?.tier || req.headers["x-user-tier"] || "standard";
};

/**
 * Create rate limiter middleware with custom options
 * @param {object} options - Override default config
 * @returns {function} Express middleware
 */
const createRateLimiter = (options = {}) => {
  return async (req, res, next) => {
    try {
      const endpoint = req.path;
      const userTier = getUserTier(req);
      const identifier = getIdentifier(req);
      
      // Get configuration for this endpoint and user tier
      const endpointConfig = { ...getConfig(endpoint, userTier), ...options };
      const { algorithm: algorithmName } = endpointConfig;

      // Get the algorithm implementation
      const algorithm = algorithms[algorithmName];
      if (!algorithm) {
        console.error(`Unknown algorithm: ${algorithmName}`);
        return next(); // Fail open
      }

      // Create a unique key combining endpoint and identifier
      const uniqueIdentifier = `${endpoint}:${identifier}`;

      // Check rate limit
      const result = await algorithm.checkLimit(uniqueIdentifier, endpointConfig);

      // Set rate limit headers
      res.set({
        "X-RateLimit-Limit": result.limit,
        "X-RateLimit-Remaining": Math.max(0, result.remaining),
        "X-RateLimit-Algorithm": result.algorithm,
      });

      if (!result.allowed) {
        // Calculate retry-after in seconds
        const retryAfterSec = Math.ceil(result.retryAfterMs / 1000);
        
        if (config.response.includeRetryAfter) {
          res.set("Retry-After", retryAfterSec);
        }

        return res.status(config.response.statusCode).json({
          error: "Rate Limit Exceeded",
          message: config.response.message,
          retryAfterMs: result.retryAfterMs,
          retryAfterSec,
        });
      }

      next();
    } catch (error) {
      console.error("Rate Limiter Error:", error);
      // Fail open - don't block requests if rate limiter fails
      next();
    }
  };
};

/**
 * Default rate limiter middleware using config defaults
 */
const rateLimiter = createRateLimiter();

/**
 * Create endpoint-specific rate limiter
 * @param {string} algorithm - "tokenBucket" or "slidingWindow"
 * @param {object} limits - { maxRequests, windowSizeMs, burstCapacity, etc. }
 * @returns {function} Express middleware
 */
const withLimits = (algorithm, limits) => {
  return createRateLimiter({ algorithm, ...limits });
};

/**
 * Reset rate limit for a specific identifier
 * @param {string} identifier - User identifier
 * @param {string} algorithm - Algorithm name
 */
const resetLimit = async (identifier, algorithm = "tokenBucket") => {
  const algo = algorithms[algorithm];
  if (algo) {
    await algo.resetLimit(identifier);
  }
};

module.exports = rateLimiter;
module.exports.createRateLimiter = createRateLimiter;
module.exports.withLimits = withLimits;
module.exports.resetLimit = resetLimit;
module.exports.algorithms = algorithms;