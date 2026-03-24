/**
 * 日志模块
 * 使用 Winston 记录应用运行日志
 */
const winston = require('winston');
const path = require('path');
const fs = require('fs');

class Logger {
  constructor() {
    this.logDir = path.join(__dirname, '../../logs');
    this.ensureLogDir();
    this.logger = this.createLogger();
  }

  ensureLogDir() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  createLogger() {
    const today = new Date().toISOString().split('T')[0];
    
    return winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.errors({ stack: true }),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          let log = `${timestamp} [${level.toUpperCase()}] ${message}`;
          if (Object.keys(meta).length > 0) {
            log += ` ${JSON.stringify(meta)}`;
          }
          return log;
        })
      ),
      transports: [
        // 控制台输出
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.printf(({ timestamp, level, message }) => {
              return `${timestamp} ${level}: ${message}`;
            })
          )
        }),
        // 文件输出 - 每日日志
        new winston.transports.File({
          filename: path.join(this.logDir, `app-${today}.log`),
          level: 'info'
        }),
        // 错误日志
        new winston.transports.File({
          filename: path.join(this.logDir, `error-${today}.log`),
          level: 'error'
        })
      ]
    });
  }

  info(message, meta = {}) {
    this.logger.info(message, meta);
  }

  warn(message, meta = {}) {
    this.logger.warn(message, meta);
  }

  error(message, meta = {}) {
    this.logger.error(message, meta);
  }

  debug(message, meta = {}) {
    this.logger.debug(message, meta);
  }

  /**
   * 记录求职申请结果
   */
  logApplication(platform, jobData, status, error = null) {
    const logEntry = {
      platform,
      jobTitle: jobData.title,
      company: jobData.company,
      url: jobData.url,
      status,
      timestamp: new Date().toISOString(),
      error: error?.message || error
    };
    
    this.info(`求职申请结果: ${platform} - ${jobData.title} @ ${jobData.company} - ${status}`, logEntry);
    
    // 同时写入申请日志文件
    const today = new Date().toISOString().split('T')[0];
    const appLogPath = path.join(this.logDir, `applications-${today}.jsonl`);
    
    fs.appendFileSync(appLogPath, JSON.stringify(logEntry) + '\n', 'utf8');
  }
}

module.exports = new Logger();
