/**
 * Indeed 自动投递模块
 */

const logger = require('../utils/logger');

class IndeedApplier {
  constructor(config, applier) {
    this.config = config;
    this.applier = applier;
    this.platformConfig = config.platforms?.indeed || {};
    this.humanBehavior = applier.humanBehavior;
    this.resultTracker = applier.resultTracker;
  }

  /**
   * 执行 Indeed 求职投递
   */
  async apply(resumeData) {
    const { page } = this.applier;
    const keywords = this.platformConfig.searchKeywords || ['software engineer'];
    const locations = this.platformConfig.locations || ['US'];
    
    let appliedCount = 0;

    for (const keyword of keywords) {
      for (const location of locations) {
        if (this.resultTracker.isDailyLimitReached()) {
          logger.info('已达到每日投递上限');
          return appliedCount;
        }

        try {
          // 搜索职位
          const searchUrl = `https://www.indeed.com/jobs?q=${encodeURIComponent(keyword)}&l=${encodeURIComponent(location)}&sort=date`;
          await page.goto(searchUrl);
          
          // 等待页面加载
          await this.humanBehavior.waitForLoad(page);
          await this.humanBehavior.randomDelay();

          // 随机滚动
          await this.humanBehavior.humanScroll(page);

          // 获取职位卡片
          const jobs = await page.$$('.jobsearch-ResultsList > li');
          logger.info(`找到 ${jobs.length} 个职位: ${keyword} - ${location}`);

          for (const job of jobs) {
            if (this.resultTracker.isDailyLimitReached()) break;

            try {
              await this.humanBehavior.randomMouseMove(page);

              // 点击职位
              const jobLink = await job.$('.jobtitle');
              if (!jobLink) continue;

              await jobLink.click();
              await this.humanBehavior.randomDelay();

              // 获取职位详情
              const jobData = await this.getJobDetails(page);
              
              if (this.resultTracker.hasApplied(jobData.url)) {
                logger.debug(`跳过已申请职位: ${jobData.title}`);
                this.resultTracker.record('indeed', jobData, 'skipped');
                continue;
              }

              if (!this.shouldApply(jobData)) {
                logger.debug(`跳过不匹配职位: ${jobData.title}`);
                this.resultTracker.record('indeed', jobData, 'skipped');
                continue;
              }

              // 申请职位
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

    logger.info(`Indeed 平台完成，今日已投递 ${appliedCount} 个职位`);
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
      title: await getText('.jobsearch-JobInfoHeader-title') || await getText('h1'),
      company: await getText('.jobsearch-CompanyInfoContainer .css-16z89ua') || await getText('.company_name'),
      location: await getText('.jobsearch-JobInfoHeader-subtitle') || await getText('.location'),
      url: await getAttribute('.jobsearch-CompanyInfoContainer a', 'href') || page.url(),
      description: await getText('#jobDescriptionText') || await getText('.job-desc')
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
      // 查找申请按钮
      const applyButton = await page.$('#applyButton') || 
                          await page.$('.indeed-apply-button') ||
                          await page.$('button:has-text("Apply Now")') ||
                          await page.$('a:has-text("Apply")');

      if (!applyButton) {
        logger.debug('未找到申请按钮');
        this.resultTracker.record('indeed', jobData, 'skipped', '无申请按钮');
        return false;
      }

      // 在 Indeed，每个职位的申请方式不同
      const isEasyApply = await page.$('.indeed-apply-button');
      
      if (isEasyApply) {
        // Easy Apply 流程
        await this.humanBehavior.humanClick(page, applyButton);
        await this.humanBehavior.randomDelay();

        // 等待表单
        await page.waitForSelector('#apply-form', { timeout: 5000 }).catch(() => {});

        if (resumeData) {
          await this.fillApplicationForm(page, resumeData);
        }

        // 提交
        const submitButton = await page.$('button[type="submit"]');
        if (submitButton) {
          await this.humanBehavior.think();
          await submitButton.click();
          await this.humanBehavior.randomDelay();
          
          // 检查成功
          const success = await page.$('.indeed-thankyou') || await page.$('.success-message');
          this.resultTracker.record('indeed', jobData, success ? 'applied' : 'failed');
          return !!success;
        }
      } else {
        // 跳转到公司网站申请
        logger.debug('需要跳转到公司网站申请');
        this.resultTracker.record('indeed', jobData, 'skipped', '外部申请');
        return false;
      }

      return false;

    } catch (error) {
      logger.error(`申请表单填写失败: ${error.message}`);
      this.resultTracker.record('indeed', jobData, 'failed', error.message);
      return false;
    }
  }

  /**
   * 填写申请表单
   */
  async fillApplicationForm(page, resumeData) {
    try {
      const fields = [
        { selector: 'input[name="name"], input#name', value: resumeData.fullName },
        { selector: 'input[name="email"], input[type="email"]', value: resumeData.email },
        { selector: 'input[name="phone"], input[type="tel"]', value: resumeData.phone }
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
}

module.exports = IndeedApplier;