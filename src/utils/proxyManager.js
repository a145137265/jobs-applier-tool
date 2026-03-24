/**
 * 代理IP管理模块
 * 管理代理IP池，支持轮换和健康检查
 */
const logger = require('./logger');

class ProxyManager {
  constructor(config) {
    this.config = config;
    this.proxies = config.proxy?.list || [];
    this.enabled = config.proxy?.enabled || false;
    this.currentIndex = 0;
    this.failedProxies = new Set();
    this.usageCount = new Map();
  }

  /**
   * 获取下一个代理
   */
  getNextProxy() {
    if (!this.enabled || this.proxies.length === 0) {
      return null;
    }

    // 过滤掉失败的代理
    const availableProxies = this.proxies.filter(p => !this.failedProxies.has(p));
    
    if (availableProxies.length === 0) {
      logger.warn('所有代理均已失败，重置失败列表');
      this.failedProxies.clear();
      return this.getNextProxy();
    }

    // 轮换获取
    const proxy = availableProxies[this.currentIndex % availableProxies.length];
    this.currentIndex++;
    
    // 记录使用次数
    const count = this.usageCount.get(proxy) || 0;
    this.usageCount.set(proxy, count + 1);

    return this.parseProxy(proxy);
  }

  /**
   * 解析代理字符串
   */
  parseProxy(proxyStr) {
    // 支持格式: user:pass@host:port 或 host:port
    const withAuth = proxyStr.match(/^(.+?):(.+?)@(.+?):(\d+)$/);
    if (withAuth) {
      return {
        username: withAuth[1],
        password: withAuth[2],
        host: withAuth[3],
        port: withAuth[4],
        url: `http://${withAuth[1]}:${withAuth[2]}@${withAuth[3]}:${withAuth[4]}`
      };
    }

    const withoutAuth = proxyStr.match(/^(.+?):(\d+)$/);
    if (withoutAuth) {
      return {
        host: withoutAuth[1],
        port: withoutAuth[2],
        url: `http://${withoutAuth[1]}:${withoutAuth[2]}`
      };
    }

    return null;
  }

  /**
   * 标记代理失败
   */
  markFailed(proxyUrl) {
    if (this.enabled) {
      this.failedProxies.add(proxyUrl);
      logger.warn(`代理失败: ${proxyUrl}`);
    }
  }

  /**
   * 标记代理成功
   */
  markSuccess(proxyUrl) {
    if (this.enabled && this.failedProxies.has(proxyUrl)) {
      this.failedProxies.delete(proxyUrl);
      logger.info(`代理恢复: ${proxyUrl}`);
    }
  }

  /**
   * 获取代理状态
   */
  getStatus() {
    return {
      enabled: this.enabled,
      total: this.proxies.length,
      available: this.proxies.length - this.failedProxies.size,
      failed: this.failedProxies.size,
      current: this.proxies[this.currentIndex % this.proxies.length] || 'N/A'
    };
  }

  /**
   * 测试代理连通性（可选）
   */
  async testProxy(proxy) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const response = await fetch('https://www.google.com', {
        agent: new (require('http').Agent)({ 
          host: proxy.host, 
          port: proxy.port 
        }),
        signal: controller.signal
      });

      clearTimeout(timeout);
      return response.ok;
    } catch (error) {
      return false;
    }
  }
}

module.exports = ProxyManager;
