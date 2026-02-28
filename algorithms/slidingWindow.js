/**
 * Sliding Window Log Algorithm Implementation
 * 
 * Features:
 * - Precise rate limiting without boundary issues
 * - Atomic operations using Lua script (no race conditions)
 * - Uses Redis sorted sets for timestamp storage
 * 
 * How it works:
 * - Stores timestamp of each request in a sorted set
 * - Removes expired timestamps outside the window
 * - Counts requests within the current window
 * - More accurate than fixed window at window boundaries
 */

const redisClient = require("../redisClient");

// Lua script for atomic sliding window operation
const SLIDING_WINDOW_SCRIPT = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local windowSizeMs = tonumber(ARGV[2])
  local maxRequests = tonumber(ARGV[3])
  local ttl = tonumber(ARGV[4])
  local requestId = ARGV[5]

  -- Calculate window start time
  local windowStart = now - windowSizeMs

  -- Remove expired entries outside the window
  redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)

  -- Count current requests in window
  local currentCount = redis.call('ZCARD', key)

  -- Check if request can be allowed
  if currentCount < maxRequests then
    -- Add new request timestamp with unique ID to handle concurrent requests
    redis.call('ZADD', key, now, requestId)
    redis.call('EXPIRE', key, ttl)
    
    local remaining = maxRequests - currentCount - 1
    return {1, remaining, 0}  -- allowed, remaining, retry after
  else
    -- Get oldest request to calculate retry time
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retryAfterMs = 0
    
    if #oldest >= 2 then
      local oldestTime = tonumber(oldest[2])
      retryAfterMs = math.max(0, (oldestTime + windowSizeMs) - now)
    end
    
    redis.call('EXPIRE', key, ttl)
    return {0, 0, retryAfterMs}  -- denied, 0 remaining, retry after ms
  end
`;

/**
 * Generate unique request ID for sorted set
 */
const generateRequestId = () => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Sliding Window Rate Limiter
 * @param {string} identifier - User IP or ID
 * @param {object} config - Rate limit configuration
 * @returns {object} { allowed: boolean, remaining: number, retryAfterMs: number }
 */
const checkLimit = async (identifier, config) => {
  const { maxRequests = 100, windowSizeMs = 60000 } = config;

  const key = `ratelimit:slidingwindow:${identifier}`;
  const now = Date.now();
  const ttl = Math.ceil(windowSizeMs / 1000) + 60; // TTL with buffer
  const requestId = generateRequestId();

  try {
    const result = await redisClient.eval(SLIDING_WINDOW_SCRIPT, {
      keys: [key],
      arguments: [
        now.toString(),
        windowSizeMs.toString(),
        maxRequests.toString(),
        ttl.toString(),
        requestId,
      ],
    });

    const [allowed, remaining, retryAfterMs] = result;

    return {
      allowed: allowed === 1,
      remaining: parseInt(remaining),
      retryAfterMs: parseInt(retryAfterMs),
      limit: maxRequests,
      algorithm: "slidingWindow",
    };
  } catch (error) {
    console.error("Sliding Window Error:", error);
    // Fail open - allow request if Redis fails
    return {
      allowed: true,
      remaining: -1,
      retryAfterMs: 0,
      limit: maxRequests,
      algorithm: "slidingWindow",
      error: true,
    };
  }
};

/**
 * Reset the rate limit for a specific identifier
 * @param {string} identifier - User IP or ID
 */
const resetLimit = async (identifier) => {
  const key = `ratelimit:slidingwindow:${identifier}`;
  await redisClient.del(key);
};

/**
 * Get current usage stats for an identifier
 * @param {string} identifier - User IP or ID
 * @param {number} windowSizeMs - Window size in milliseconds
 * @returns {object} { count: number, oldestRequest: number }
 */
const getStats = async (identifier, windowSizeMs = 60000) => {
  const key = `ratelimit:slidingwindow:${identifier}`;
  const now = Date.now();
  const windowStart = now - windowSizeMs;

  try {
    // Remove expired and count
    await redisClient.zRemRangeByScore(key, "-inf", windowStart);
    const count = await redisClient.zCard(key);
    const oldest = await redisClient.zRange(key, 0, 0, { WITHSCORES: true });

    return {
      count,
      oldestRequest: oldest.length > 0 ? oldest[0].score : null,
    };
  } catch (error) {
    console.error("Stats Error:", error);
    return { count: -1, oldestRequest: null };
  }
};

module.exports = { checkLimit, resetLimit, getStats };
