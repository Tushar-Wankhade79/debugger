const express = require("express");
const rateLimiter = require("./rateLimiter");
const { withLimits } = require("./rateLimiter");

const app = express();
const PORT = 3000;

// Trust proxy for proper IP detection behind load balancers
app.set("trust proxy", true);

// Serve frontend
app.use(express.static("public"));
app.use(express.json());

/**
 * Demo endpoints with different rate limiting strategies
 */

// Default endpoint - uses Token Bucket from config (100 req/min, burst: 20)
app.get("/api/data", rateLimiter, (req, res) => {
  res.json({ 
    message: "✅ Request Successful!",
    endpoint: "/api/data",
    algorithm: "Token Bucket (default)",
  });
});

// Token Bucket endpoint - great for handling bursts
// Allows burst of 10, refills 5 tokens every 5 seconds
app.get("/api/burst", withLimits("tokenBucket", {
  burstCapacity: 10,
  refillRate: 5,
  refillIntervalMs: 5000,
  windowSizeMs: 60000,
}), (req, res) => {
  res.json({
    message: "✅ Burst Request Successful!",
    endpoint: "/api/burst",
    algorithm: "Token Bucket",
    config: "10 burst capacity, 5 tokens/5sec refill",
  });
});

// Sliding Window endpoint - precise rate limiting
// Strict 20 requests per minute, no bursts
app.get("/api/strict", withLimits("slidingWindow", {
  maxRequests: 20,
  windowSizeMs: 60000,
}), (req, res) => {
  res.json({
    message: "✅ Strict Request Successful!",
    endpoint: "/api/strict",
    algorithm: "Sliding Window",
    config: "20 requests per minute",
  });
});

// Premium endpoint - higher limits for premium users
// Uses sliding window with 200 req/min
app.get("/api/premium", withLimits("slidingWindow", {
  maxRequests: 200,
  windowSizeMs: 60000,
}), (req, res) => {
  res.json({
    message: "✅ Premium Request Successful!",
    endpoint: "/api/premium",
    algorithm: "Sliding Window",
    config: "200 requests per minute",
  });
});

// Basic/Free tier endpoint - lower limits
// 5 requests per minute
app.get("/api/basic", withLimits("tokenBucket", {
  burstCapacity: 5,
  refillRate: 1,
  refillIntervalMs: 12000,
  windowSizeMs: 60000,
}), (req, res) => {
  res.json({
    message: "✅ Basic Request Successful!",
    endpoint: "/api/basic",
    algorithm: "Token Bucket",
    config: "5 burst capacity, 1 token/12sec",
  });
});

// Health check - no rate limiting
app.get("/health", (req, res) => {
  res.json({ status: "healthy", timestamp: new Date().toISOString() });
});

// Configuration info endpoint
app.get("/api/info", (req, res) => {
  res.json({
    endpoints: {
      "/api/data": "Default Token Bucket (100/min, burst: 20)",
      "/api/burst": "Token Bucket (burst: 10, refill: 5/5sec)",
      "/api/strict": "Sliding Window (20/min exact)",
      "/api/premium": "Sliding Window (200/min)",
      "/api/basic": "Token Bucket (5/min)",
    },
    algorithms: ["tokenBucket", "slidingWindow"],
    headers: {
      "X-RateLimit-Limit": "Maximum requests allowed",
      "X-RateLimit-Remaining": "Requests remaining",
      "X-RateLimit-Algorithm": "Algorithm being used",
      "Retry-After": "Seconds until limit resets (on 429)",
    },
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Distributed Rate Limiter running on http://localhost:${PORT}`);
  console.log(`📊 Endpoints available:`);
  console.log(`   - /api/data    (Token Bucket - default)`);
  console.log(`   - /api/burst   (Token Bucket - burst friendly)`);
  console.log(`   - /api/strict  (Sliding Window - precise)`);
  console.log(`   - /api/premium (Sliding Window - high limit)`);
  console.log(`   - /api/basic   (Token Bucket - low limit)`);
  console.log(`   - /api/info    (Configuration info)`);
});