/**
 * 配置管理模块
 * 负责加载、合并和验证配置文件
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// 加载环境变量
dotenv.config();

class Config {
  constructor() {
    this.config = {};
    this.configDir = path.join(__dirname, '../../config');
    this.userConfigPath = path.join(this.configDir, 'user.json');
  }

  /**
   * 加载配置
   */
  load() {
    // 加载默认配置
    const defaultConfig = this.loadJson(
      path.join(this.configDir, 'default.json')
    );
    
    // 加载用户配置（如果存在）
    let userConfig = {};
    if (fs.existsSync(this.userConfigPath)) {
      userConfig = this.loadJson(this.userConfigPath);
    }
    
    // 合并配置
    this.config = this.deepMerge(defaultConfig, userConfig);
    
    // 从环境变量覆盖
    this.applyEnvOverrides();
    
    // 验证配置
    this.validate();
    
    return this.config;
  }

  /**
   * 加载 JSON 文件
   */
  loadJson(filePath) {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(content);
    } catch (error) {
      console.warn(`警告: 无法加载配置文件 ${filePath}: ${error.message}`);
      return {};
    }
  }

  /**
   * 深度合并对象
   */
  deepMerge(target, source) {
    const result = { ...target };
    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = this.deepMerge(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    return result;
  }

  /**
   * 应用环境变量覆盖
   */
  applyEnvOverrides() {
    const envMappings = {
      'LINKEDIN_EMAIL': ['platforms', 'linkedin', 'email'],
      'LINKEDIN_PASSWORD': ['platforms', 'linkedin', 'password'],
      'GLASSDOOR_EMAIL': ['platforms', 'glassdoor', 'email'],
      'GLASSDOOR_PASSWORD': ['platforms', 'glassdoor', 'password'],
      'RESUME_PATH': ['resume', 'path'],
      'PROXY_ENABLED': ['proxy', 'enabled'],
      'HEADLESS': ['app', 'headless'],
      'MAX_DAILY_APPLICATIONS': ['app', 'maxDailyApplications']
    };

    for (const [envKey, configPath] of Object.entries(envMappings)) {
      const value = process.env[envKey];
      if (value !== undefined) {
        this.setNestedValue(this.config, configPath, value);
      }
    }
  }

  /**
   * 设置嵌套值
   */
  setNestedValue(obj, path, value) {
    let current = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {};
      current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
  }

  /**
   * 验证配置
   */
  validate() {
    const required = ['app', 'browser', 'delay'];
    for (const key of required) {
      if (!this.config[key]) {
        throw new Error(`缺少必需配置: ${key}`);
      }
    }

    // 验证平台配置
    const platforms = this.config.platforms || {};
    let hasEnabledPlatform = false;
    for (const [name, config] of Object.entries(platforms)) {
      if (config.enabled) {
        hasEnabledPlatform = true;
        if (!config.searchKeywords || config.searchKeywords.length === 0) {
          throw new Error(`平台 ${name} 启用了但未配置搜索关键词`);
        }
      }
    }

    if (!hasEnabledPlatform) {
      throw new Error('至少需要启用一个招聘平台');
    }
  }

  /**
   * 获取配置值
   */
  get(key) {
    if (!this.config) this.load();
    if (!key) return this.config;
    
    const keys = key.split('.');
    let value = this.config;
    for (const k of keys) {
      value = value?.[k];
    }
    return value;
  }

  /**
   * 保存用户配置
   */
  saveUserConfig(userConfig) {
    fs.writeFileSync(
      this.userConfigPath,
      JSON.stringify(userConfig, null, 2),
      'utf8'
    );
  }
}

module.exports = new Config();
