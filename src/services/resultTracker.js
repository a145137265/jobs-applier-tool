/**
 * 投递结果追踪模块
 * 记录和管理所有求职申请的结果
 */
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class ResultTracker {
  constructor(config) {
    this.config = config;
    this.resultsDir = config.output?.resultsDir || './data/results';
    this.ensureResultsDir();
    this.results = [];
    this.loadTodayResults();
  }

  ensureResultsDir() {
    if (!fs.existsSync(this.resultsDir)) {
      fs.mkdirSync(this.resultsDir, { recursive: true });
    }
  }

  /**
   * 加载今天的已有结果
   */
  loadTodayResults() {
    const todayFile = this.getTodayFilePath();
    if (fs.existsSync(todayFile)) {
      try {
        const content = fs.readFileSync(todayFile, 'utf8');
        const lines = content.split('\n').filter(l => l.trim());
        this.results = lines.map(line => {
          try {
            return JSON.parse(line);
          } catch (e) {
            return null;
          }
        }).filter(r => r);
      } catch (error) {
        console.warn('加载今日结果失败:', error.message);
      }
    }
  }

  getTodayFilePath() {
    const today = new Date().toISOString().split('T')[0];
    return path.join(this.resultsDir, `applications-${today}.jsonl`);
  }

  /**
   * 记录申请结果
   */
  record(platform, jobData, status, error = null) {
    const record = {
      id: uuidv4(),
      platform,
      jobTitle: jobData.title,
      company: jobData.company,
      url: jobData.url,
      location: jobData.location,
      status, // 'success' | 'failed' | 'skipped' | 'applied'
      appliedAt: new Date().toISOString(),
      error: error?.message || error
    };

    this.results.push(record);
    this.saveResult(record);

    return record;
  }

  /**
   * 保存单条结果到文件
   */
  saveResult(record) {
    const filePath = this.getTodayFilePath();
    fs.appendFileSync(filePath, JSON.stringify(record) + '\n', 'utf8');
  }

  /**
   * 检查是否已经申请过该职位
   */
  hasApplied(url) {
    return this.results.some(r => r.url === url && (r.status === 'success' || r.status === 'applied'));
  }

  /**
   * 获取今日统计
   */
  getTodayStats() {
    const platformStats = {};
    const statusCounts = {
      success: 0,
      failed: 0,
      skipped: 0,
      applied: 0
    };

    for (const result of this.results) {
      // 平台统计
      if (!platformStats[result.platform]) {
        platformStats[result.platform] = {
          total: 0,
          success: 0,
          failed: 0,
          skipped: 0
        };
      }
      platformStats[result.platform].total++;
      
      // 状态统计
      if (statusCounts[result.status] !== undefined) {
        statusCounts[result.status]++;
      }
      
      if (result.status === 'success' || result.status === 'applied') {
        platformStats[result.platform].success++;
      } else if (result.status === 'failed') {
        platformStats[result.platform].failed++;
      } else if (result.status === 'skipped') {
        platformStats[result.platform].skipped++;
      }
    }

    return {
      total: this.results.length,
      ...statusCounts,
      byPlatform: platformStats
    };
  }

  /**
   * 获取详细报告
   */
  getDetailedReport() {
    const stats = this.getTodayStats();
    const recentResults = this.results.slice(-20);
    
    let report = '\n';
    report += '='.repeat(50) + '\n';
    report += '📊 求职申请统计报告\n';
    report += '='.repeat(50) + '\n';
    report += `📅 日期: ${new Date().toISOString().split('T')[0]}\n`;
    report += `⏰ 时间: ${new Date().toLocaleTimeString('zh-CN')}\n\n`;
    
    report += '📈 总体统计:\n';
    report += `  - 总申请数: ${stats.total}\n`;
    report += `  ✅ 成功: ${stats.success + stats.applied}\n`;
    report += `  ❌ 失败: ${stats.failed}\n`;
    report += `  ⏭️  跳过: ${stats.skipped}\n\n`;
    
    report += '📋 分平台统计:\n';
    for (const [platform, pStats] of Object.entries(stats.byPlatform)) {
      const successRate = pStats.total > 0 
        ? Math.round((pStats.success / pStats.total) * 100) 
        : 0;
      report += `  ${platform}:\n`;
      report += `    总数: ${pStats.total} | 成功: ${pStats.success} | 失败: ${pStats.failed} | 跳过: ${pStats.skipped}\n`;
      report += `    成功率: ${successRate}%\n`;
    }
    
    report += '\n📝 最近申请:\n';
    for (const result of recentResults.slice(-5).reverse()) {
      const icon = result.status === 'success' || result.status === 'applied' ? '✅' : result.status === 'failed' ? '❌' : '⏭️';
      report += `  ${icon} ${result.platform} - ${result.jobTitle} @ ${result.company}\n`;
    }
    
    report += '='.repeat(50) + '\n';
    
    return report;
  }

  /**
   * 导出结果为 Excel
   */
  exportToExcel() {
    const XLSX = require('xlsx');
    
    const data = this.results.map(r => ({
      平台: r.platform,
      职位: r.jobTitle,
      公司: r.company,
      地点: r.location,
      URL: r.url,
      状态: r.status,
      申请时间: r.appliedAt,
      错误信息: r.error || ''
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '求职申请');
    
    const exportPath = path.join(
      this.resultsDir, 
      `applications-${new Date().toISOString().split('T')[0]}.xlsx`
    );
    
    XLSX.writeFile(wb, exportPath);
    return exportPath;
  }

  /**
   * 检查是否达到每日限制
   */
  isDailyLimitReached() {
    const maxDaily = this.config.app?.maxDailyApplications || 50;
    const todayStats = this.getTodayStats();
    return (todayStats.success + todayStats.applied) >= maxDaily;
  }
}

module.exports = ResultTracker;
