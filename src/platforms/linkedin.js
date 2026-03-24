/**
 * LinkedIn 自动投递模块
 */

const logger = require('../utils/logger');

class LinkedInApplier {
  constructor(config, applier) {
    this.config = config;
    this.applier = applier;
    this.platformConfig = config.platforms?.linkedin || {};
    this.humanBehavior = applier.humanBehavior;
    this.resultTracker = applier.resultTracker;
  }

  /**
   * 执行 LinkedIn 求职投递
   */
  async apply(resumeData) {
    const { page } = this.applier;
    const keywords = this.platformConfig.searchKeywords || ['software engineer'];
    const locations = this.platformConfig.locations || ['United States'];
    
    let appliedCount = 0;

    for (const keyword of keywords) {
      for (const location of locations) {
        if (this.resultTracker.isDailyLimitReached()) {
          logger.info('已达到每日投递上限');
          return appliedCount;
        }

        try {
          // 搜索职位
          const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keyword)}&location=${encodeURIComponent(location)}&sortBy=DD`;
          await page.goto(searchUrl);
          
          // 等待页面加载
          await this.humanBehavior.waitForLoad(page);
          await this.humanBehavior.randomDelay();

          // 随机滚动
          await this.humanBehavior.humanScroll(page);

          // 获取职位列表
          const jobs = await page.$$('.job-card-container');
          logger.info(`找到 ${jobs.length} 个职位: ${keyword} - ${location}`);

          for (const job of jobs) {
            if (this.resultTracker.isDailyLimitReached()) break;

            try {
              // 记录鼠标移动，模拟人类
              await this.humanBehavior.randomMouseMove(page);

              // 点击职位卡片
              await job.click();
              await this.humanBehavior.randomDelay();

              // 获取职位详情
              const jobData = await this.getJobDetails(page);
              
              // 检查是否已申请
              if (this.resultTracker.hasApplied(jobData.url)) {
                logger.debug(`跳过已申请职位: ${jobData.title}`);
                this.resultTracker.record('linkedin', jobData, 'skipped');
                continue;
              }

              // 检查是否匹配过滤条件
              if (!this.shouldApply(jobData)) {
                logger.debug(`跳过不匹配职位: ${jobData.title}`);
                this.resultTracker.record('linkedin', jobData, 'skipped');
                continue;
              }

              // 申请职位
              const success = await this.applyToJob(page, jobData, resumeData);
              
              if (success) {
                appliedCount++;
                logger.info(`✅ 申请成功: ${jobData.title} @ ${jobData.company}`);
              }

              // 随机延迟避免过快
              await this.humanBehavior.randomDelay();

            } catch (error) {
              logger.error(`申请职位失败: ${error.message}`);
            }
          }

        } catch (error) {
          logger.error(`搜索失败: ${keyword} - ${location}: ${error.message}`);
        }
      }
    }

    logger.info(`LinkedIn 平台完成，今日已投递 ${appliedCount} 个职位`);
    return appliedCount;
  }

  /**
   * 获取职位详情
   */
  async getJobDetails(page) {
    // 等待详情加载
    await this.humanBehavior.sleep(1000);

    const getText = async (selector) => {
      try {
        const el = await page.$(selector);
        return el ? await el.textContent() : '';
      } catch {
        return '';
      }
    };

    const getAttribute = async (selector, attr) => {
      try {
        const el = await page.$(selector);
        return el ? await el.getAttribute(attr) : '';
      } catch {
        return '';
      }
    };

    return {
      title: await getText('.job-card-list__title') || await getText('h2'),
      company: await getText('.job-card-container__company-name') || await getText('.sub-nav-cta__company'),
      location: await getText('.job-card-container__metadata-item') || await getText('.job-details-skill-match-status-list__text'),
      url: await getAttribute('a.job-card-list__title', 'href') || await page.url(),
      description: await getText('.job-description') || await getText('.show-more-less-html__markup')
    };
  }

  /**
   * 检查是否应该申请该职位
   */
  shouldApply(jobData) {
    const filters = this.config.filters || {};
    
    // 排除公司
    if (filters.excludedCompanies?.includes(jobData.company)) {
      return false;
    }

    // 排除关键词
    const fullText = `${jobData.title} ${jobData.description}`.toLowerCase();
    for (const keyword of filters.excludedKeywords || []) {
      if (fullText.includes(keyword.toLowerCase())) {
        return false;
      }
    }

    return true;
  }

  /**
   * 申请职位
   */
  async applyToJob(page, jobData, resumeData) {
    try {
      // 查找"申请"按钮
      const applyButton = await page.$('button[aria-label*="Apply"]') || 
                          await page.$('.jobs-apply-button') ||
                          await page.$('button:has-text("Apply")');

      if (!applyButton) {
        logger.debug('未找到申请按钮，可能需要登录或该职位不可直接申请');
        this.resultTracker.record('linkedin', jobData, 'skipped', '无申请按钮');
        return false;
      }

      // 点击申请按钮
      await this.humanBehavior.humanClick(page, applyButton);
      await this.humanBehavior.randomDelay();

      // 等待申请表单加载
      await page.waitForSelector('.jobs-easy-apply-form-section__group', { timeout: 5000 }).catch(() => {});

      // 填写表单
      if (resumeData) {
        await this.fillApplicationForm(page, resumeData);
      }

      // 提交申请
      const submitButton = await page.$('button[aria-label*="Submit"]') ||
                          await page.$('button:has-text("Submit")') ||
                          await page.$('button[type="submit"]');

      if (submitButton) {
        // 模拟人类审核表单
        await this.humanBehavior.think();
        
        await submitButton.click();
        await this.humanBehavior.randomDelay();

        // 检查是否成功
        const successIndicator = await page.$('.artdeco ModalDismissalIndicator');
        if (successIndicator) {
          // 关闭弹窗
          await successIndicator.click();
        }

        this.resultTracker.record('linkedin', jobData, 'applied');
        return true;
      }

      // 如果没有提交按钮，记录为已完成但未提交
      this.resultTracker.record('linkedin', jobData, 'skipped', '无法提交');
      return false;

    } catch (error) {
      logger.error(`申请表单填写失败: ${error.message}`);
      this.resultTracker.record('linkedin', jobData, 'failed', error.message);
      return false;
    }
  }

  /**
   * 填写申请表单
   */
  async fillApplicationForm(page, resumeData) {
    try {
      // 尝试自动填写各字段
      const fields = [
        { selector: 'input[name="name"], input[id="name"]', value: resumeData.fullName },
        { selector: 'input[name="email"], input[type="email"]', value: resumeData.email },
        { selector: 'input[name="phone"], input[type="tel"]', value: resumeData.phone },
        { selector: 'input[name="location"], input[name="city"]', value: resumeData.location }
      ];

      for (const field of fields) {
        if (field.value) {
          const input = await page.$(field.selector);
          if (input) {
            await this.humanBehavior.humanType(page, field.selector, field.value);
            logger.debug(`填写字段: ${field.selector}`);
          }
        }
      }

      // 上传简历（如需要）
      const resumeInput = await page.$('input[type="file"]');
      if (resumeInput) {
        const resumePath = this.config.resume?.path;
        if (resumePath) {
          await resumeInput.setInputFiles(resumePath);
          logger.debug('简历已上传');
        }
      }

    } catch (error) {
      logger.debug(`表单填写出错: ${error.message}`);
    }
  }

  /**
   * 登录 LinkedIn
   */
  async login(page) {
    const { email, password } = this.platformConfig;
    
    if (!email || !password) {
      logger.warn('未配置 LinkedIn 登录凭据');
      return false;
    }

    try {
      await page.goto('https://www.linkedin.com/login');
      await this.humanBehavior.waitForLoad(page);
      
      await this.humanBehavior.humanType(page, '#username', email);
      await this.humanBehavior.humanType(page, '#password', password);
      
      await page.click('button[type="submit"]');
      await this.humanBehavior.randomDelay();

      // 检查是否登录成功
      const avatar = await page.$('.profile-card__image');
      return !!avatar;
    } catch (error) {
      logger.error(`LinkedIn 登录失败: ${error.message}`);
      return false;
    }
  }
}

module.exports = LinkedApplier;