# 求职自动投递工具 (Jobs Applier Tool)

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-blue" alt="Version">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License">
  <img src="https://img.shields.io/badge/node-%3E%3D14.0.0-yellow" alt="Node Version">
</p>

> 🤖 基于 Playwright 的自动化求职投递工具，模拟真实用户行为，支持多平台投递

## ✨ 功能特性

- **多平台支持**: LinkedIn、Indeed、Glassdoor 等主流招聘平台
- **人类行为模拟**: 模拟真实用户的鼠标移动、键盘输入、滚动等行为，防止被检测为机器人
- **代理 IP 支持**: 支持代理池轮换，避免 IP 被封禁
- **智能过滤**: 可配置职位过滤条件（薪资、经验、公司等）
- **简历自动解析**: 支持 PDF/TXT 格式简历，自动提取信息填表
- **投递结果追踪**: 完整的申请记录统计，支持导出 Excel
- **定时任务**: 支持定时光行投递任务
- **详细日志**: 完整的运行日志，便于调试和问题排查

## 🚀 快速开始

### 环境要求

- Node.js >= 14.0.0
- npm 或 yarn

### 安装

```bash
# 克隆项目
git clone https://github.com/a145137265/jobs-applier-tool.git
cd jobs-applier-tool

# 安装依赖
npm install
```

### 配置

复制并修改配置文件：

```bash
cp config/default.json config/user.json
```

然后编辑 `config/user.json`，配置你的账号信息：

```json
{
  "platforms": {
    "linkedin": {
      "enabled": true,
      "email": "your-email@example.com",
      "password": "your-password"
    },
    "indeed": {
      "enabled": true
    }
  },
  "resume": {
    "path": "./data/resume.pdf"
  }
}
```

或者使用环境变量：

```bash
export LINKEDIN_EMAIL="your-email@example.com"
export LINKEDIN_PASSWORD="your-password"
export RESUME_PATH="./data/resume.pdf"
```

### 运行

```bash
# 常规模式（定时运行）
npm start

# 开发模式（显示浏览器）
npm run dev

# 只运行一次
node src/index.js --once

# 查看今日统计
node src/index.js --stats
```

## 📖 配置说明

### 基本配置 (config/default.json)

```json
{
  "app": {
    "name": "Jobs Applier Tool",
    "version": "1.0.0",
    "headless": true,          // 无头模式
    "maxConcurrency": 1,       // 并发数
    "maxDailyApplications": 50, // 每日投递上限
    "cooldownHours": 6         // 投递间隔时间
  },
  "browser": {
    "userDataDir": "./data/browser-data",
    "viewport": { "width": 1280, "height": 720 },
    "userAgent": "Mozilla/5.0 ..."
  },
  "delay": {
    "minMs": 3000,             // 最小操作间隔（毫秒）
    "maxMs": 8000,             // 最大操作间隔
    "typingSpeed": { "min": 50, "max": 150 } // 打字速度
  },
  "filters": {
    "jobTypes": ["full-time", "contract"],
    "experienceLevels": ["entry", "mid", "senior"],
    "remoteOnly": false,
    "excludedCompanies": ["公司A", "公司B"],
    "excludedKeywords": ["不支持sponsor", "要求中文"]
  },
  "platforms": {
    "linkedin": { "enabled": true, ... },
    "indeed": { "enabled": true, ... },
    "glassdoor": { "enabled": false, ... }
  },
  "proxy": {
    "enabled": false,
    "list": ["host:port", "user:pass@host:port"]
  },
  "resume": {
    "path": "./data/resume.pdf",
    "textPath": "./data/resume.txt"
  }
}
```

### 代理配置

支持 HTTP/HTTPS/SOCKS5 代理：

```json
{
  "proxy": {
    "enabled": true,
    "list": [
      "127.0.0.1:8080",
      "user:password@192.168.1.1:3128"
    ]
  }
}
```

## 📁 项目结构

```
jobs-applier-tool/
├── config/
│   ├── default.json      # 默认配置
│   └── user.json         # 用户配置（不提交）
├── data/
│   ├── browser-data/     # 浏览器数据（登录状态等）
│   ├── results/          # 投递结果
│   └── resume.pdf        # 简历文件
├── logs/
│   └── app-YYYY-MM-DD.log  # 运行日志
├── src/
│   ├── index.js          # 主入口
│   ├── config/           # 配置管理
│   ├── platforms/        # 平台模块
│   │   ├── linkedin.js
│   │   ├── indeed.js
│   │   └── glassdoor.js
│   ├── services/         # 服务模块
│   │   ├── resumeParser.js
│   │   └── resultTracker.js
│   └── utils/
│       ├── humanBehavior.js   # 人类行为模拟
│       ├── logger.js          # 日志
│       └── proxyManager.js    # 代理管理
├── package.json
└── README.md
```

## 📊 结果输出

投递结果会自动保存到 `./data/results/` 目录：

- `applications-YYYY-MM-DD.jsonl` - JSON 格式详细记录
- `applications-YYYY-MM-DD.xlsx` - Excel 格式（可通过 `--stats` 自动生成）

运行 `node src/index.js --stats` 查看今日统计：

```
==================================================
📊 求职申请统计报告
==================================================
📅 日期: 2024-01-15
⏰ 时间: 14:30:00

📈 总体统计:
  - 总申请数: 15
  ✅ 成功: 12
  ❌ 失败: 2
  ⏭️  跳过: 1

📋 分平台统计:
  linkedin:
    总数: 10 | 成功: 8 | 失败: 1 | 跳过: 1
    成功率: 80%
  indeed:
    总数: 5 | 成功: 4 | 失败: 1 | 跳过: 0
    成功率: 80%

📝 最近申请:
  ✅ linkedin - Software Engineer @ Google
  ✅ indeed - Frontend Developer @ Meta
==================================================
```

## ⚠️ 注意事项

1. **遵守平台规则**: 请合理设置投递频率，避免账号被封禁
2. **账号安全**: 建议使用专用账号，定期检查账号状态
3. **代理使用**: 使用高匿名代理效果更好，但成本也更高
4. **验证码**: 目前不自动处理验证码，需要手动处理一次后保存浏览器状态

## 🔧 常见问题

### Q: 浏览器被检测为机器人怎么办？
A: 尝试设置 `headless: false` 模式运行，检查是否有反爬措施。也可以使用代理或更换 User-Agent。

### Q: 投递失败怎么办？
A: 检查日志文件中的错误信息，常见原因包括：登录状态失效、职位已关闭、需要外部申请等。

### Q: 如何定时运行？
A: 默认支持定时运行模式（每 `cooldownHours` 小时运行一次）。也可以使用 cron job。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

MIT License

---

## 💖 打赏支持

如果这个工具对你有帮助，欢迎赞赏支持！

| 支付方式 | 地址/二维码 |
|---------|------------|
| <img src="https://cdn.jsdelivr.net/gh/Wechat-miniprogram/miniprogram-demo/images/pay.png" width="80"/> | 微信支付 |
| Alipay | [支付宝付款码](https://qr.alipay.com/fkxxx) |
| USDT (TRC20) | `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t` |

感谢你的支持！🙏