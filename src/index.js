/**
 * 求职自动投递工具 - 主入口
 * 
 * 功能：
 * - 多平台自动投递（LinkedIn, Indeed, Glassdoor等）
 * - 代理IP轮换
 * - 人类行为模拟
 * - 简历自动填写
 * - 投递结果追踪
 * 
 * 使用方法：
 *   node src/index.js           正常运行
 *   node src/index.js --dev     开发模式（显示浏览器）
 *   node src/index.js --once    只运行一次
 *   node src/index.js --stats   显示今日统计
 */

const { chromium } = require('playwright');
const path = require('path');

// 引入配置
const configLoader = require('./config');
const logger = require('./utils/logger');
const HumanBehavior = require('./utils/humanBehavior');
const ProxyManager = require('./utils/proxyManager');
const ResumeParser = require('./services/resumeParser');
const ResultTracker = require('./services/resultTracker');

// 平台模块
const LinkedInApplier = require('./platforms/linkedin');
const IndeedApplier = require('./platforms/indeed');
const GlassdoorApplier = require('./platforms/glassdoor');

class JobsApplier {
  constructor() {
    this.config = null;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.humanBehavior = null;
    this.proxyManager = null;
    this.resumeParser = null;
    this.resultTracker = null;
    this.platforms = {};
    this.isRunning = false;
  }

  /**
   * 初始化
   */
  async init() {
    // 加载配置
    this.config = configLoader.load();
    
    // 初始化日志
    logger.info('='.repeat(50));
    logger.info('🚀 求职自动投递工具启动');
    logger.info(`版本: ${this.config.app?.version || '1.0.0'}`);
    logger.info('='.repeat(50));

    // 初始化各个模块
    this.humanBehavior = new HumanBehavior(this.config);
    this.proxyManager = new ProxyManager(this.config);
    this.resultTracker = new ResultTracker(this.config);

    // 解析简历
    const resumePath = this.config.resume?.path || './data/resume.pdf';
    this.resumeParser = new ResumeParser(resumePath);
    try {
      await this.resumeParser.parse();
      logger.info('✅ 简历解析完成');
    } catch (error) {
      logger.warn(`⚠️ 简历解析失败: ${error.message}，将继续但不自动填写简历`);
    }

    // 检查每日限制
    if (this.resultTracker.isDailyLimitReached()) {
      logger.warn('已达到今日投递上限，明日再来吧！');
      process.exit(0);
    }

    // 初始化平台
    this.initPlatforms();

    return this;
  }

  /**
   * 初始化平台
   */
  initPlatforms() {
    const platformConfigs = this.config.platforms || {};

    if (platformConfigs.linkedin?.enabled) {
      this.platforms.linkedin = new LinkedInApplier(this.config, this);
      logger.info('✅ LinkedIn 平台已加载');
    }

    if (platformConfigs.indeed?.enabled) {
      this.platforms.indeed = new IndeedApplier(this.config, this);
      logger.info('✅ Indeed 平台已加载');
    }

    if (platformConfigs.glassdoor?.enabled) {
      this.platforms.glassdoor = new GlassdoorApplier(this.config, this);
      logger.info('✅ Glassdoor 平台已加载');
    }
  }

  /**
   * 创建浏览器
   */
  async createBrowser() {
    const isHeadless = this.config.app?.headless !== false;
    const userDataDir = this.config.browser?.userDataDir || './data/browser-data';

    // 获取代理
    const proxy = this.proxyManager.getNextProxy();
    
    const launchOptions = {
      headless: isHeadless,
      userDataDir,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    };

    // 应用代理设置
    if (proxy) {
      launchOptions.proxy = {
        server: `http://${proxy.host}:${proxy.port}`,
        username: proxy.username,
        password: proxy.password
      };
      logger.info(`🌐 使用代理: ${proxy.host}:${proxy.port}`);
    }

    // 设置自定义 userAgent
    const userAgent = this.config.browser?.userAgent || HumanBehavior.getRandomUserAgent();

    this.browser = await chromium.launch(launchOptions);
    this.context = await this.browser.newContext({
      userAgent,
      viewport: this.config.browser?.viewport || { width: 1280, height: 720 }
    });
    
    // 设置额外的浏览器指纹
    await this.context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    });

    this.page = await this.context.newPage();
    
    // 设置超时
    this.page.setDefaultTimeout(this.config.delay?.pageLoadTimeout || 30000);

    logger.info('✅ 浏览器创建成功');
  }

  /**
   * 运行所有平台
   */
  async run() {
    if (this.isRunning) {
      logger.warn('任务正在运行中...');
      return;
    }

    this.isRunning = true;

    try {
      await this.createBrowser();

      // 获取简历数据
      let resumeData = null;
      try {
        resumeData = this.resumeParser.getFormData();
      } catch (e) {
        logger.warn('无法获取简历数据');
      }

      // 运行每个启用的平台
      for (const [platformName, platform] of Object.entries(this.platforms)) {
        logger.info(`\n📋 开始处理 ${platformName} 平台...`);
        
        try {
          await platform.apply(resumeData);
        } catch (error) {
          logger.error(`${platformName} 平台执行失败: ${error.message}`);
        }

        // 平台间随机延迟
        if (Object.keys(this.platforms).length > 1) {
          await this.humanBehavior.randomDelay();
        }
      }

      logger.info('\n' + this.resultTracker.getDetailedReport());

    } catch (error) {
      logger.error(`运行出错: ${error.message}`, { stack: error.stack });
    } finally {
      await this.cleanup();
      this.isRunning = false;
    }
  }

  /**
   * 清理资源
   */
  async cleanup() {
    if (this.page) await this.page.close().catch(() => {});
    if (this.context) await this.context.close().catch(() => {});
    if (this.browser) await this.browser.close().catch(() => {});
    logger.info('🔒 浏览器已关闭');
  }

  /**
   * 显示统计信息
   */
  showStats() {
    const stats = this.resultTracker.getTodayStats();
    console.log(this.resultTracker.getDetailedReport());
  }

  /**
   * 定时任务
   */
  async startScheduler() {
    const cooldownHours = this.config.app?.cooldownHours || 6;
    const maxDaily = this.config.app?.maxDailyApplications || 50;
    
    logger.info(`⏰ 定时任务模式启动，每 ${cooldownHours} 小时运行一次`);
    
    const runLoop = async () => {
      if (this.resultTracker.isDailyLimitReached()) {
        logger.info('已达到今日投递上限，等待明天...');
      } else {
        await this.run();
      }
      
      // 计算下次运行时间
      const nextRun = new Date(Date.now() + cooldownHours * 60 * 60 * 1000);
      logger.info(`⏰ 下次运行时间: ${nextRun.toLocaleString('zh-CN')}`);
    };

    // 立即运行一次
    await runLoop();

    // 设置定时器
    setInterval(async () => {
      await runLoop();
    }, cooldownHours * 60 * 60 * 1000);
  }
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);
  const isDev = args.includes('--dev');
  const isOnce = args.includes('--once');
  const showStats = args.includes('--stats');

  // 开发模式显示浏览器
  if (isDev) {
    process.env.HEADLESS = 'false';
  }

  const applier = new JobsApplier();
  await applier.init();

  if (showStats) {
    applier.showStats();
    process.exit(0);
  }

  if (isOnce) {
    // 只运行一次
    await applier.run();
  } else {
    // 定时运行模式
    await applier.startScheduler();
  }
}

// 优雅退出
process.on('SIGINT', async () => {
  logger.info('\n⚠️ 收到中断信号，正在退出...');
  process.exit(0);
});

process.on('unhandledRejection', (error) => {
  logger.error('未处理的Promise拒绝:', error);
});

// 运行
main().catch(error => {
  logger.error(`Fatal error: ${error.message}`);
  process.exit(1);
});