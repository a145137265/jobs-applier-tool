/**
 * Glassdoor 自动投递模块
 */

const logger = require('../utils/logger');

class GlassdoorApplier {
  constructor(config, applier) {
    this.config = config;
    this.applier = applier;
    this.platformConfig = config.platforms?.glassdoor || {};
    this.humanBehavior = applier.humanBehavior;
    this.resultTracker = applier.resultTracker;
  }

  /**
   * 执行 Glassdoor 求职投递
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
          const searchUrl = `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${encodeURIComponent(keyword)}&locT=C&locId=${encodeURIComponent(location)}`;
          await page.goto(searchUrl);
          
          await this.humanBehavior.waitForLoad(page);
          await this.humanBehavior.randomDelay();

          // 随机滚动
          await this.humanBehavior.humanScroll(page);

          // 获取职位
          const jobs = await page.$$('.JobsListjobsList___2g1g5');
          logger.info(`找到职位: ${keyword} - ${location}`);

          for (const job of jobs) {
            if (this.resultTracker.isDailyLimitReached()) break;

            try {
              await this.humanBehavior.randomMouseMove(page);
              await job.click();
              await this.humanBehavior.randomDelay();

              const jobData = await this.getJobDetails(page);
              
              if (this.resultTracker.hasApplied(jobData.url)) {
                this.resultTracker.record('glassdoor', jobData, 'skipped');
                continue;
              }

              if (!this.shouldApply(jobData)) {
                this.resultTracker.record('glassdoor', jobData, 'skipped');
                continue;
              }

              const success = await this.applyToJob(page, jobData, resumeData);
              
              if (success) {
                appliedCount++;
                logger.info(`✅ 申请成功: ${jobData.title} @ ${jobData.company}`);
              }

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

    logger.info(`Glassdoor 平台完成，今日已投递 ${appliedCount} 个职位`);
    return appliedCount;
  }

  /**
   * 获取职位详情
   */
  async getJobDetails(page) {
    await this.humanBehavior.sleep(800);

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
      title: await getText('.title_JobTitle') || await getText('h1'),
      company: await getText('.employer-name') || await getText('.employerName'),
      location: await getText('.location') || await getText('.locationDetail'),
      url: await getAttribute('.title_JobTitle a', 'href') || page.url(),
      description: await getText('.desc') || await getText('.jobDescription')
    };
  }

  /**
   * 检查是否应该申请
   */
  shouldApply(jobData) {
    const filters = this.config.filters || {};
    
    if (filters.excludedCompanies?.includes(jobData.company)) {
      return false;
    }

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
      // Glassdoor 通常跳转到外部申请
      const applyButton = await page.$('a[href*="apply"]') ||
                          await page.$('.apply-button') ||
                          await page.$('button:has-text("Apply")');

      if (!applyButton) {
        logger.debug('未找到申请按钮');
        this.resultTracker.record('glassdoor', jobData, 'skipped', '无申请按钮');
        return false;
      }

      const href = await applyButton.getAttribute('href');
      if (href && !href.startsWith('http')) {
        // 跳转到外部网站
        logger.debug('需要跳转到外部申请');
        this.resultTracker.record('glassdoor', jobData, 'skipped', '外部申请');
        return false;
      }

      await this.humanBehavior.humanClick(page, applyButton);
      await this.humanBehavior.randomDelay();

      // 检查是否在新标签页打开
      const pages = this.applier.browser.contexts()[0].pages();
      if (pages.length > 1) {
        page = pages[pages.length - 1];
        await this.humanBehavior.waitForLoad(page);

        if (resumeData) {
          await this.fillApplicationForm(page, resumeData);
        }
      }

      this.resultTracker.record('glassdoor', jobData, 'applied');
      return true;

    } catch (error) {
      logger.error(`申请失败: ${error.message}`);
      this.resultTracker.record('glassdoor', jobData, 'failed', error.message);
      return false;
    }
  }

  /**
   * 填写申请表单
   */
  async fillApplicationForm(page, resumeData) {
    try {
      const fields = [
        { selector: 'input[name="name"]', value: resumeData.fullName },
        { selector: 'input[name="email"]', value: resumeData.email },
        { selector: 'input[name="phone"]', value: resumeData.phone }
      ];

      for (const field of fields) {
        if (field.value) {
          const input = await page.$(field.selector);
          if (input) {
            await this.humanBehavior.humanType(page, field.selector, field.value);
          }
        }
      }

    } catch (error) {
      logger.debug(`表单填写出错: ${error.message}`);
    }
  }

  /**
   * 登录 Glassdoor
   */
  async login(page) {
    const { email, password } = this.platformConfig;
    
    if (!email || !password) {
      logger.warn('未配置 Glassdoor 登录凭据');
      return false;
    }

    try {
      await page.goto('https://www.glassdoor.com/index.htm');
      await this.humanBehavior.waitForLoad(page);
      
      // 点击登录按钮
      await page.click('.gd-ui-button.authHeader');
      await this.humanBehavior.randomDelay();

      await this.humanBehavior.humanType(page, '#userEmail', email);
      await this.humanBehavior.humanType(page, '#userPassword', password);
      
      await page.click('.gd-ui-button.authZonesubmitButton');
      await this.humanBehavior.randomDelay();

      return true;
    } catch (error) {
      logger.error(`Glassdoor 登录失败: ${error.message}`);
      return false;
    }
  }
}

module.exports = GlassdoorApplier;