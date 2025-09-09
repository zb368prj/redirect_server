const fs = require("fs");
const path = require("path");
const morgan = require("morgan");
const rfs = require("rotating-file-stream");

const logsDir = path.join(__dirname, "..", "logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const accessLogStream = rfs.createStream("access.log", {
  interval: "1d",
  path: logsDir
});

const accessLogger = morgan("combined", { stream: accessLogStream });
const consoleLogger = morgan("dev");

const errorLogPath = path.join(logsDir, "error.log");
const errorStream = fs.createWriteStream(errorLogPath, { flags: "a" });

function logError(err, req) {
  const line = `[${new Date().toISOString()}] ${req ? req.method + " " + req.originalUrl : ""} ${err && err.stack ? err.stack : err}\n`;
  errorStream.write(line);
}

module.exports = {
  accessLogger,
  consoleLogger,
  logError
};
