/**
 * Token Bucket Algorithm Implementation
 * 
 * Features:
 * - Handles burst traffic naturally
 * - Atomic operations using Lua script (no race conditions)
 * - Configurable refill rate and burst capacity
 * 
 * How it works:
 * - Each user has a bucket with tokens
 * - Tokens are consumed on each request
 * - Tokens refill at a steady rate
 * - Burst capacity allows temporary spikes
 */

const redisClient = require("../redisClient");

// Lua script for atomic token bucket operation
// This ensures no race conditions in distributed environment
const TOKEN_BUCKET_SCRIPT = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local burstCapacity = tonumber(ARGV[2])
  local refillRate = tonumber(ARGV[3])
  local refillIntervalMs = tonumber(ARGV[4])
  local ttl = tonumber(ARGV[5])

  -- Get current bucket state
  local bucket = redis.call('HMGET', key, 'tokens', 'lastRefill')
  local tokens = tonumber(bucket[1])
  local lastRefill = tonumber(bucket[2])

  -- Initialize bucket if it doesn't exist
  if tokens == nil then
    tokens = burstCapacity
    lastRefill = now
  end

  -- Calculate tokens to add based on elapsed time
  local elapsed = now - lastRefill
  local tokensToAdd = math.floor(elapsed / refillIntervalMs) * refillRate
  
  if tokensToAdd > 0 then
    tokens = math.min(burstCapacity, tokens + tokensToAdd)
    lastRefill = now
  end

  -- Check if request can be allowed
  if tokens >= 1 then
    tokens = tokens - 1
    redis.call('HMSET', key, 'tokens', tokens, 'lastRefill', lastRefill)
    redis.call('EXPIRE', key, ttl)
    return {1, tokens, 0}  -- allowed, remaining tokens, retry after (0 = not needed)
  else
    -- Calculate time until next token
    local timeUntilRefill = refillIntervalMs - (now - lastRefill)
    redis.call('HMSET', key, 'tokens', tokens, 'lastRefill', lastRefill)
    redis.call('EXPIRE', key, ttl)
    return {0, 0, timeUntilRefill}  -- denied, 0 remaining, retry after ms
  end
`;

/**
 * Token Bucket Rate Limiter
 * @param {string} identifier - User IP or ID
 * @param {object} config - Rate limit configuration
 * @returns {object} { allowed: boolean, remaining: number, retryAfterMs: number }
 */
const checkLimit = async (identifier, config) => {
  const {
    burstCapacity = 20,
    refillRate = 10,
    refillIntervalMs = 6000,
    windowSizeMs = 60000,
  } = config;

  const key = `ratelimit:tokenbucket:${identifier}`;
  const now = Date.now();
  const ttl = Math.ceil(windowSizeMs / 1000) + 60; // TTL with buffer

  try {
    const result = await redisClient.eval(TOKEN_BUCKET_SCRIPT, {
      keys: [key],
      arguments: [
        now.toString(),
        burstCapacity.toString(),
        refillRate.toString(),
        refillIntervalMs.toString(),
        ttl.toString(),
      ],
    });

    const [allowed, remaining, retryAfterMs] = result;

    return {
      allowed: allowed === 1,
      remaining: parseInt(remaining),
      retryAfterMs: parseInt(retryAfterMs),
      limit: burstCapacity,
      algorithm: "tokenBucket",
    };
  } catch (error) {
    console.error("Token Bucket Error:", error);
    // Fail open - allow request if Redis fails
    return {
      allowed: true,
      remaining: -1,
      retryAfterMs: 0,
      limit: burstCapacity,
      algorithm: "tokenBucket",
      error: true,
    };
  }
};

/**
 * Reset the rate limit for a specific identifier
 * @param {string} identifier - User IP or ID
 */
const resetLimit = async (identifier) => {
  const key = `ratelimit:tokenbucket:${identifier}`;
  await redisClient.del(key);
};

module.exports = { checkLimit, resetLimit };
