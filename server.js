const express = require("express");
const rateLimiter = require("./rateLimiter");

const app = express();
const PORT = 3000;

app.use(express.static("public")); // serve frontend
app.use(rateLimiter);

app.get("/api/data", (req, res) => {
  res.json({ message: "✅ Request Successful!" });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});