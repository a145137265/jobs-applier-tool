/**
 * 简历解析模块
 * 从 PDF 或文本文件中提取简历信息
 */
const fs = require('fs');
const path = require('path');

class ResumeParser {
  constructor(resumePath) {
    this.resumePath = resumePath;
    this.parsedData = null;
  }

  /**
   * 解析简历
   */
  async parse() {
    if (this.parsedData) {
      return this.parsedData;
    }

    if (!fs.existsSync(this.resumePath)) {
      throw new Error(`简历文件不存在: ${this.resumePath}`);
    }

    const ext = path.extname(this.resumePath).toLowerCase();
    
    try {
      if (ext === '.pdf') {
        this.parsedData = await this.parsePDF();
      } else if (ext === '.txt') {
        this.parsedData = this.parseText();
      } else {
        throw new Error(`不支持的简历格式: ${ext}`);
      }

      return this.parsedData;
    } catch (error) {
      throw new Error(`简历解析失败: ${error.message}`);
    }
  }

  /**
   * 解析 PDF 简历
   */
  async parsePDF() {
    try {
      const pdfParse = require('pdf-parse');
      const dataBuffer = fs.readFileSync(this.resumePath);
      const data = await pdfParse(dataBuffer);
      
      return this.extractFields(data.text);
    } catch (error) {
      // 如果 pdf-parse 失败，尝试返回基本结构
      return this.extractFields(`[PDF内容无法解析，请确保简历文件可读]`);
    }
  }

  /**
   * 解析文本简历
   */
  parseText() {
    const content = fs.readFileSync(this.resumePath, 'utf8');
    return this.extractFields(content);
  }

  /**
   * 从文本中提取字段
   */
  extractFields(text) {
    // 提取个人信息
    const fields = {
      raw: text,
      name: this.extractName(text),
      email: this.extractEmail(text),
      phone: this.extractPhone(text),
      location: this.extractLocation(text),
      summary: this.extractSummary(text),
      skills: this.extractSkills(text),
      experience: this.extractExperience(text),
      education: this.extractEducation(text)
    };

    return fields;
  }

  /**
   * 提取姓名（简单实现）
   */
  extractName(text) {
    // 尝试找到名字模式 - 通常在文件开头
    const lines = text.split('\n').filter(l => l.trim());
    if (lines.length > 0) {
      const firstLine = lines[0].trim();
      // 检查是否像名字（不太长，不包含特殊字符）
      if (firstLine.length < 50 && !firstLine.includes('@') && !firstLine.includes('http')) {
        return firstLine;
      }
    }
    return 'Unknown';
  }

  /**
   * 提取邮箱
   */
  extractEmail(text) {
    const emailRegex = /[\w.-]+@[\w.-]+\.\w+/gi;
    const matches = text.match(emailRegex);
    return matches ? matches[0] : '';
  }

  /**
   * 提取电话
   */
  extractPhone(text) {
    // 匹配各种电话格式
    const phoneRegex = /(?:\+?1[-.\s]?)?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}/g;
    const matches = text.match(phoneRegex);
    return matches ? matches[0] : '';
  }

  /**
   * 提取地址/位置
   */
  extractLocation(text) {
    const locationPatterns = [
      /(?i)(?:location|address|city)[:\s]+([^\n]+)/,
      /(?i)(San Francisco|New York|Seattle|Boston|Austin|Los Angeles|Chicago)[\s,]?[A-Z]{2}?/,
    ];
    
    for (const pattern of locationPatterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1] || match[0];
      }
    }
    return '';
  }

  /**
   * 提取个人简介
   */
  extractSummary(text) {
    const summaryPatterns = [
      /(?i)(?:summary|profile|about)[:\s]*([^\n]{50,500})/i,
    ];
    
    for (const pattern of summaryPatterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }
    return '';
  }

  /**
   * 提取技能列表
   */
  extractSkills(text) {
    const skills = [];
    
    // 常见技术关键词
    const skillKeywords = [
      'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust',
      'React', 'Vue', 'Angular', 'Node.js', 'Express', 'Django', 'Flask',
      'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform',
      'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis',
      'Git', 'CI/CD', 'Jenkins', 'Linux', 'REST', 'GraphQL',
      'Machine Learning', 'AI', 'Data Science', 'TensorFlow', 'PyTorch'
    ];

    for (const skill of skillKeywords) {
      if (text.toLowerCase().includes(skill.toLowerCase())) {
        skills.push(skill);
      }
    }

    return [...new Set(skills)];
  }

  /**
   * 提取工作经验
   */
  extractExperience(text) {
    const experiences = [];
    const lines = text.split('\n');
    
    // 简单的时间检测
    const datePattern = /(?i)(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,]+\d{4}|(?:20\d{2})/gi;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.match(datePattern) && line.length > 10) {
        experiences.push({
          text: line,
          lineNumber: i
        });
      }
    }

    return experiences.slice(0, 5); // 返回前5个
  }

  /**
   * 提取教育背景
   */
  extractEducation(text) {
    const education = [];
    const eduKeywords = ['Bachelor', 'Master', 'PhD', 'University', 'College', 'Degree'];
    
    const lines = text.split('\n');
    for (const line of lines) {
      for (const keyword of eduKeywords) {
        if (line.toLowerCase().includes(keyword.toLowerCase())) {
          education.push(line.trim());
          break;
        }
      }
    }

    return education.slice(0, 3);
  }

  /**
   * 获取用于表单填写的简化数据
   */
  getFormData() {
    if (!this.parsedData) {
      throw new Error('请先调用 parse() 方法');
    }

    return {
      fullName: this.parsedData.name,
      firstName: this.parsedData.name.split(' ')[0] || '',
      lastName: this.parsedData.name.split(' ').slice(1).join(' ') || '',
      email: this.parsedData.email,
      phone: this.parsedData.phone,
      location: this.parsedData.location,
      summary: this.parsedData.summary,
      skills: this.parsedData.skills.join(', '),
      resumeText: this.parsedData.raw
    };
  }
}

module.exports = ResumeParser;
