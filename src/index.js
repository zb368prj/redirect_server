// src/index.js (bản vá an toàn)
const express = require("express");
const fs = require("fs");
const path = require("path");
const helmet = require("helmet");
const { trackEvent } = require("./utils/ga");

require("dotenv").config();

let accessLogger, consoleLogger, logError;
try {
  // đảm bảo đường dẫn đúng và module export đúng tên
  const logger = require("./logger");
  accessLogger = logger.accessLogger;
  consoleLogger = logger.consoleLogger;
  logError = logger.logError;
} catch (e) {
  console.warn("[WARN] Không load được ./logger:", e.message);
  // tạo fallback logger tối giản
  accessLogger = (req, _res, next) => { console.log(`${req.method} ${req.originalUrl}`); next(); };
  consoleLogger = undefined; // không dùng
  logError = (err) => console.error(err);
}

const { isValidHttpUrl } = require("./utils/validate");

const app = express();

// ENV
const PORT = process.env.PORT || 3000;
const REDIRECT_STATUS = Number(process.env.REDIRECT_STATUS) || 301; // 301 hoặc 302
const PERSIST_QUERY = String(process.env.PERSIST_QUERY || "true").toLowerCase() === "true";
const TRUST_PROXY = String(process.env.TRUST_PROXY || "false").toLowerCase() === "true";


// --- Load redirects.json ---
const redirectsPath = path.join(__dirname, "redirects.json");
if (!fs.existsSync(redirectsPath)) {
  console.error("Không tìm thấy src/redirects.json");
  process.exit(1);
}

let redirects = {};
try {
  redirects = JSON.parse(fs.readFileSync(redirectsPath, "utf8"));
} catch (e) {
  console.error("Lỗi đọc redirects.json:", e.message);
  process.exit(1);
}

// --- Đăng ký từng route chuyển hướng ---
Object.entries(redirects).forEach(([routePath, config]) => {
  const { to: targetUrl } = config;

  // Lấy measurement_id và api_secret từ .env
  const envKey = routePath.replace("/", "").toUpperCase(); // Chuyển "/bl" thành "BL"
  const measurement_id = process.env[`GA_MEASUREMENT_ID_${envKey}`];
  const api_secret = process.env[`GA_API_SECRET_${envKey}`];

  if (!targetUrl || !measurement_id || !api_secret) {
    console.warn(`Bỏ qua route ${routePath} vì thiếu 'to', 'measurement_id' hoặc 'api_secret'`);
    return;
  }

  app.get(routePath, async (req, res) => {
    // Gửi sự kiện đến GA
    try {
      await trackEvent(routePath, req.ip, req.get("User-Agent"), measurement_id, api_secret);
      console.log(`Đã ghi nhận sự kiện cho path: ${routePath}`);
    } catch (err) {
      console.error(`Lỗi khi gửi sự kiện cho path ${routePath}:`, err.message);
    }

    // Chuyển hướng người dùng
    let finalUrl = targetUrl;

    if (PERSIST_QUERY && Object.keys(req.query || {}).length > 0) {
      const u = new URL(targetUrl);
      for (const [k, v] of Object.entries(req.query)) {
        if (Array.isArray(v)) v.forEach(val => u.searchParams.append(k, val));
        else u.searchParams.set(k, v);
      }
      finalUrl = u.toString();
    }

    res.redirect(REDIRECT_STATUS, finalUrl);
  });
});

// --- Trang chủ test hoặc liệt kê (tuỳ chọn) ---
// app.get("/", (_req, res) => {
//   const list = Object.entries(redirects)
//     .map(([path, cfg]) => `<li><code>${path}</code> → <code>${cfg.to}</code></li>`)
//     .join("");
//   res.send(`
//     <!DOCTYPE html>
//     <html>
//       <head>
//         <title>Redirect Server</title>
//         <!-- Google tag (gtag.js) -->
//         <script async src="https://www.googletagmanager.com/gtag/js?id=G-M15PE16G6J"></script>
//         <script>
//           window.dataLayer = window.dataLayer || [];
//           function gtag(){dataLayer.push(arguments);}
//           gtag('js', new Date());
//           gtag('config', 'G-M15PE16G6J');
//         </script>
//       </head>
//       <body>
//         <h1>Redirect Server</h1>
//       </body>
//     </html>
//   `);
// });

app.get("/bl", async (req, res) => {
  const routePath = "/bl";
  const config = redirects[routePath];

  if (!config || !config.to) {
    return res.status(404).send("Not Found");
  }

  const targetUrl = config.to;

  // Lấy measurement_id và api_secret từ .env
  const measurement_id = process.env.GA_MEASUREMENT_ID_BL;
  const api_secret = process.env.GA_API_SECRET_BL;

  if (!measurement_id || !api_secret) {
    console.error(`Thiếu measurement_id hoặc api_secret cho path ${routePath}`);
    return res.status(500).send("Internal Server Error");
  }

  // Gửi sự kiện đến GA
  try {
    await trackEvent(routePath, req.ip, req.get("User-Agent"), measurement_id, api_secret);
    console.log(`Đã ghi nhận sự kiện cho path: ${routePath}`);
  } catch (err) {
    console.error(`Lỗi khi gửi sự kiện cho path ${routePath}:`, err.message);
  }

  // Chuyển hướng người dùng
  res.redirect(REDIRECT_STATUS, targetUrl);
});

// --- Healthcheck (tuỳ chọn) ---
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// --- 404 handler (LUÔN phải đặt cuối) ---
app.use((req, res) => {
  const msg = `[404] Not found: ${req.method} ${req.originalUrl}`;
  if (typeof logError === "function") logError(msg, req);  // Ghi error.log
  res.status(404).json({ error: "Not Found", path: req.originalUrl });
});

// --- Error handler (500) ---
app.use((err, req, res, _next) => {
  if (typeof logError === "function") logError(err, req);
  res.status(500).json({ error: "Internal Server Error" });
});

// --- Start server ---
app.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`);
});
