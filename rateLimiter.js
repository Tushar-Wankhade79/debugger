const redisClient = require("./redisClient");

const WINDOW_TIME = 60; // seconds
const MAX_REQUESTS = 10;

const rateLimiter = async (req, res, next) => {
  try {
    const userIP = req.ip; // identify user
    const key = `rate_limit:${userIP}`;

    const requests = await redisClient.get(key);

    if (requests === null) {
      // First request
      await redisClient.set(key, MAX_REQUESTS - 1, {
        EX: WINDOW_TIME,
      });
      return next();
    }

    if (parseInt(requests) > 0) {
      await redisClient.decr(key);
      return next();
    }

    return res.status(429).json({
      message: "Too Many Requests. Try again later.",
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

module.exports = rateLimiter;