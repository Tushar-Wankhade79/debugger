# Distributed Rate Limiter (Node.js & Redis)

A lightweight, high-performance API rate limiter built with **Node.js**, **Express**, and **Redis**. Designed to protect backend endpoints against traffic spikes, brute-force attacks, and abuse across distributed server instances.

## Features

- **Distributed State Management:** Uses Redis to synchronize request counters and token states across multiple application instances.
- **Multiple Rate Limiting Algorithms:** Modular architecture inside `/algorithms` (supports strategies such as Token Bucket and Sliding Window).
- **Configurable Rules:** Centralized threshold, window duration, and Redis connection settings in `/config`.
- **Interactive Dashboard / Test UI:** Includes static frontend files in `/public` for testing and visualizing rate-limit responses (`200 OK` vs `429 Too Many Requests`).
- **Bundled Windows Redis Binary:** Includes `Redis-x64-5.0.14.1` for quick local setup and testing on Windows machines without external installation.

## Project Structure

```text
debugger/
├── algorithms/          # Rate-limiting algorithm implementations
├── config/              # Rate limit thresholds and environment configurations
├── public/              # Frontend UI / test client files
├── Redis-x64-5.0.14.1/  # Local Redis server binaries (Windows)
├── rateLimiter.js       # Express middleware for enforcing rate limits
├── redisClient.js       # Redis client connection and error handling
├── server.js            # Main Express server entry point
└── package.json         # Project dependencies and scripts

git clone [https://github.com/Tushar-Wankhade79/debugger.git](https://github.com/Tushar-Wankhade79/debugger.git)
cd debugger

npm install

.\Redis-x64-5.0.14.1\redis-server.exe

redis-server

node server.js

### Quick Tip Before Committing
Notice that `node_modules` and `Redis-x64-5.0.14.1.zip` are currently tracked in your repo. If you want to keep the repository clean later, you can add `node_modules/` and `*.zip` to your `.gitignore` file—and if you customize the algorithm names inside your `algorithms/` folder, feel free to update the **Features** section above to match their exact filenames.

<FollowUp label="Want me to also draft your Claude for Open Source application answers based on this repo?" query="Help me draft the 'Reach and impact' and 'Subscription plans' responses for my Claude for Open Source application using my debugger rate limiter project."/>
