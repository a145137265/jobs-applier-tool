/**
 * 人类行为模拟模块
 * 用于模拟真实用户的操作行为，防止被检测为机器人
 */
const logger = require('./logger');

class HumanBehavior {
  constructor(config) {
    this.config = config;
    this.delayConfig = config.delay || {};
    this.minDelay = this.delayConfig.minMs || 3000;
    this.maxDelay = this.delayConfig.maxMs || 8000;
    this.typingSpeed = this.delayConfig.typingSpeed || { min: 50, max: 150 };
  }

  /**
   * 生成随机延迟
   */
  randomDelay() {
    const delay = this.randomInt(this.minDelay, this.maxDelay);
    return this.sleep(delay);
  }

  /**
   * 快速延迟（用于页面内操作）
   */
  quickDelay() {
    const delay = this.randomInt(500, 1500);
    return this.sleep(delay);
  }

  /**
   * 随机等待一段时间
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 生成指定范围内的随机整数
   */
  randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * 生成随机浮点数
   */
  randomFloat(min, max) {
    return Math.random() * (max - min) + min;
  }

  /**
   * 模拟人类输入（带随机延迟）
   */
  async humanType(page, selector, text, options = {}) {
    const speedMin = this.typingSpeed.min;
    const speedMax = this.typingSpeed.max;
    
    await page.click(selector);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    
    for (const char of text) {
      await page.keyboard.type(char, { delay: this.randomInt(speedMin, speedMax) });
      
      // 随机添加额外延迟
      if (Math.random() < 0.1) {
        await this.sleep(this.randomInt(50, 200));
      }
    }
    
    if (options.blurAfter) {
      await page.click('body');
    }
  }

  /**
   * 模拟人类点击（带随机移动和延迟）
   */
  async humanClick(page, selector) {
    // 先随机移动鼠标
    await page.mouse.move(
      this.randomInt(0, 500),
      this.randomInt(0, 500)
    );
    
    // 等待一小段时间
    await this.sleep(this.randomInt(100, 300));
    
    // 点击
    await page.click(selector);
  }

  /**
   * 模拟滚动行为
   */
  async humanScroll(page, options = {}) {
    const scrolls = options.count || this.randomInt(2, 5);
    const viewportHeight = options.viewportHeight || 800;
    
    for (let i = 0; i < scrolls; i++) {
      const scrollAmount = this.randomInt(viewportHeight * 0.3, viewportHeight * 0.8);
      await page.evaluate((amount) => {
        window.scrollBy(0, amount);
      }, scrollAmount);
      
      await this.sleep(this.randomInt(500, 1500));
    }
  }

  /**
   * 模拟页面加载等待
   */
  async waitForLoad(page) {
    await page.waitForLoadState('domcontentloaded');
    await this.sleep(this.randomInt(500, 1000));
    
    // 随机等待网络空闲
    if (Math.random() < 0.5) {
      try {
        await page.waitForLoadState('networkidle', { timeout: 5000 });
      } catch (e) {
        // 忽略超时
      }
    }
  }

  /**
   * 随机鼠标移动
   */
  async randomMouseMove(page) {
    const moves = this.randomInt(3, 8);
    for (let i = 0; i < moves; i++) {
      await page.mouse.move(
        this.randomInt(100, 1000),
        this.randomInt(100, 600),
        { steps: this.randomInt(5, 15) }
      );
      await this.sleep(this.randomInt(50, 150));
    }
  }

  /**
   * 随机选择下拉选项
   */
  async randomSelect(page, selector) {
    const options = await page.$$eval(`${selector} option`, opts => opts.map(o => o.value).filter(v => v));
    if (options.length > 0) {
      const randomOption = options[Math.floor(Math.random() * options.length)];
      await page.selectOption(selector, randomOption);
      return true;
    }
    return false;
  }

  /**
   * 随机勾选/取消勾选复选框
   */
  async randomCheckBox(page, selector) {
    const isChecked = await page.$eval(selector, el => el.checked);
    // 70% 概率勾选
    if (!isChecked && Math.random() < 0.7) {
      await page.check(selector);
    }
  }

  /**
   * 模拟思考时间
   */
  async think() {
    const thinkTime = this.randomInt(1000, 3000);
    logger.debug(`思考中... ${thinkTime}ms`);
    return this.sleep(thinkTime);
  }

  /**
   * 获取随机用户代理（如果需要）
   */
  static getRandomUserAgent() {
    const userAgents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15'
    ];
    return userAgents[Math.floor(Math.random() * userAgents.length)];
  }
}

module.exports = HumanBehavior;
