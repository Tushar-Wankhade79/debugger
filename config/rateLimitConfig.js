/**
 * Rate Limiter Configuration
 * Configurable limits per endpoint, user tier, or default
 */

const config = {
  // Default rate limit settings
  default: {
    algorithm: "tokenBucket", // "tokenBucket" or "slidingWindow"
    maxRequests: 100,         // Max requests allowed
    windowSizeMs: 60000,      // Time window in milliseconds (1 minute)
    // Token Bucket specific
    refillRate: 10,           // Tokens added per refill interval
    refillIntervalMs: 6000,   // Refill every 6 seconds (10 tokens/6s = ~100/min)
    burstCapacity: 20,        // Allow burst of up to 20 requests
  },

  // Per-endpoint configuration
  endpoints: {
    "/api/data": {
      algorithm: "tokenBucket",
      maxRequests: 100,
      windowSizeMs: 60000,
      refillRate: 10,
      refillIntervalMs: 6000,
      burstCapacity: 20,
    },
    "/api/premium": {
      algorithm: "slidingWindow",
      maxRequests: 500,
      windowSizeMs: 60000,
    },
    "/api/basic": {
      algorithm: "slidingWindow",
      maxRequests: 50,
      windowSizeMs: 60000,
    },
  },

  // Per-user tier configuration (can override endpoint config)
  userTiers: {
    premium: {
      multiplier: 5, // 5x the normal limit
    },
    standard: {
      multiplier: 1,
    },
    free: {
      multiplier: 0.5, // Half the normal limit
    },
  },

  // Response configuration
  response: {
    statusCode: 429,
    message: "Too Many Requests. Please try again later.",
    includeRetryAfter: true,
  },
};

/**
 * Get configuration for a specific endpoint
 * @param {string} endpoint - The API endpoint path
 * @param {string} userTier - Optional user tier
 * @returns {object} Configuration object
 */
const getConfig = (endpoint, userTier = "standard") => {
  const endpointConfig = config.endpoints[endpoint] || config.default;
  const tierConfig = config.userTiers[userTier] || config.userTiers.standard;

  return {
    ...endpointConfig,
    maxRequests: Math.floor(endpointConfig.maxRequests * tierConfig.multiplier),
    burstCapacity: endpointConfig.burstCapacity
      ? Math.floor(endpointConfig.burstCapacity * tierConfig.multiplier)
      : undefined,
  };
};

module.exports = { config, getConfig };
