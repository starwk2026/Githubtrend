<div align="center">

# GitHub 中文雷达

**搜项目 · 看热榜 · 找技能 · 装软件——把整个 GitHub 翻译成中文，装进你自己的网站。**

[![GitHub Pages](https://img.shields.io/badge/在线演示-GitHub%20Pages-2f81f7?style=flat-square)](https://starwk2026.github.io/Githubtrend/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square)]()
[![Made with](https://img.shields.io/badge/Made%20with-HTML%2FJS%20%2B%20Python-orange?style=flat-square)]()

[在线演示](https://starwk2026.github.io/Githubtrend/) · [功能亮点](#-为什么值得收藏) · [三步部署](#-三步部署到你自己的-github) · [架构](#-技术架构)

</div>

---

## 📸 界面预览

**🔥 热门榜单** — 分类热榜 + 中文描述 + 热度条

![热门榜单界面](docs/screenshots/trending.png)

**📦 应用商店** — 开源软件一键下载，5 种镜像加速

![应用商店界面](docs/screenshots/store.png)

**📈 Skill 周榜** — GitHub Skill 涨星排行

![Skill 周榜界面](docs/screenshots/skill-weekly.png)

---

## ✨ 为什么值得收藏

| 痛点 | 本项目的解法 |
|---|---|
| GitHub 搜项目只能看英文描述 | 🇨🇳 项目描述、开发者 Bio、Topic、README **按需翻译成中文**，项目名保留原文不误译 |
| 不知道现在什么项目火 | 🔥 **8 大分类热榜**，星标榜 / 近期活跃 / 综合热度三种视角，每 6 小时自动更新 |
| 热榜里混进冷门项目 | 🛡️ **千星硬门槛**：第 10 名不足 1k 的分类直接剔除，只留真正热门 |
| 找不到某技术栈的高手和项目 | 🧠 **技能搜索**：同时搜开发者资料和相关仓库 Topic |
| GitHub 下载慢、Release 选包难 | 📦 **应用商店**：24 款精选开源应用，自动按平台推荐安装包，5 种镜像加速下载 |
| 想自己搭一个但要花钱 | 💰 **零服务器成本**：GitHub Pages + Actions，公开仓库免费额度足够 |
| 访客想支持项目却找不到入口 | ⭐ 页面顶部和页脚都有 **Star 按钮**，手机端也清晰可见，一键直达仓库 |

---

## 🚀 五大功能

### 🔍 项目 / 技能搜索
- 按关键词、语言、Topic、最少星标、排序方式搜索 GitHub 项目
- "技能"模式同时返回**相关开发者**（Bio / 用户名）和相关项目
- 结果描述自动翻译为中文，点卡片可看中文 README

### 🔥 热门分类榜单
- AI / 大模型、Web 前端、后端 / API、移动端、DevOps / 云原生、数据库 / 存储、安全 / 渗透、效率工具 / CLI
- 三种视图：**星标榜** / **近期活跃** / **综合热度**
- 每 6 小时由 Actions 自动抓取，页面端每 10 分钟检查更新，支持手动"立即刷新"
- 多 Topic 采用 **OR 合并查询**（不是 AND），避免搜不到高星项目；千星门槛保证含金量

### 📈 Skill 周榜
- GitHub Skill 涨星周榜 Top 10，每张卡片含涨星数、场景标签和中文用法说明

### 📦 应用商店
- 精选 24 款真正带安装包的开源应用（Komi Store、LocalSend、Immich、OBS、Motrix 等）
- 实时拉取最新 Release，按你的操作系统智能推荐安装包（参考 Komi Store 的选包逻辑）
- 5 种下载镜像：GitHub 直连 / ghfast.top / gh-proxy.com / moeyy.xyz / ghps.cc，可切换、可测速
- 下载链接自动拼接镜像前缀，下载慢时换一个源即可

### 🇨🇳 一键中文化
- 描述、Bio、Topic、README 按需翻译，结果浏览器本地缓存
- README 默认翻译前 12000 字符，可随时切换原文
- 翻译服务不可用时自动降级为英文原文，不影响其他功能

---

## 🚀 三步部署到你自己的 GitHub

1. **用本仓库作为模板**，或把 ZIP 内容上传到你新建的公开仓库（仓库名随意，例如 `Githubtrend`）。
   - 解压后拖**文件夹里的内容**，不要拖外层文件夹
   - 隐藏目录 `.github/` 必须带上，否则自动更新不工作
2. **开启 Pages**：仓库 `Settings → Pages` → Source 选 `Deploy from a branch` → `main / root` → Save。
3. **给 Actions 写权限并跑一次**：`Settings → Actions → General → Workflow permissions` → 勾 `Read and write permissions`；然后到 `Actions` 标签手动运行 **Update GitHub Trending ZH** 一次。

完成后访问：

```text
https://<你的用户名>.github.io/<仓库名>/
```

> 如果刚配好 Pages 是 404，等 1–2 分钟；如果改了 `app.js` 或 `styles.css` 但页面没变，把 `index.html` 里引用末尾的版本号 `?v=...` 改一下，强制浏览器刷新缓存。

---

## 🏗 技术架构

```mermaid
flowchart LR
    A[GitHub Search API] -->|每6小时定时抓取| B[GitHub Actions]
    B -->|生成 JSON| C[data/trending.json]
    C --> D[GitHub Pages]
    D --> E[前端页面]
    E -->|实时搜索 / Release| A
    E -->|按需翻译| F[公开翻译接口]
    E -->|镜像加速下载| G[社区镜像源]
```

- **纯前端**：HTML + CSS + 原生 JS，无构建步骤，无框架依赖。
- **数据生成脚本**：Python 标准库实现，无第三方依赖，支持 `--dry-run` / `--limit` 调试。
- **自动更新**：GitHub Actions cron 定时生成数据并提交回仓库。

---

## 📁 目录结构

```text
.
├── index.html                       # 页面入口（含资源版本号，防缓存）
├── styles.css                       # 样式
├── app.js                           # 前端逻辑：搜索 / 榜单 / 商店 / 翻译
├── config.json                      # 分类、门槛、刷新频率、Topic 中文词典
├── data/
│   ├── trending.json                # Actions 生成的分类热榜数据
│   ├── skill-weekly.json            # Skill 涨星周榜静态快照
│   └── store-apps.json              # 应用商店精选目录
├── docs/screenshots/                # 界面截图
├── scripts/generate_trending.py     # 无第三方依赖的数据生成脚本
├── .github/workflows/
│   └── update-trending.yml          # 定时更新工作流
├── PROJECT_SHOWCASE.md              # 作品集版项目说明
├── README.md
└── LICENSE
```

---

## ⚙️ 自定义配置

改 `config.json` 即可，无需改代码：

```json
{
  "refreshMinutes": 10,
  "trending": {
    "perCategory": 10,
    "recentDays": 30,
    "minStars": 1000,
    "hotThreshold": 1000
  },
  "categories": [
    {
      "id": "ai",
      "name": "AI / 大模型",
      "icon": "🤖",
      "topics": ["ai", "llm", "machine-learning"],
      "languages": ["Python"]
    }
  ],
  "topicTranslations": {
    "llm": "大语言模型"
  }
}
```

| 字段 | 作用 |
|---|---|
| `minStars` | 搜索时的星标硬门槛 |
| `hotThreshold` | 第 10 名星数门槛，不足则整个分类不算热门、自动剔除 |
| `perCategory` | 每个分类展示几条 |
| `recentDays` | "近期活跃"的时间窗口（天） |

改完重新跑一次 Actions 生效。前端读取 `config.json` 失败时有内置默认值兜底。

---

## 🔑 GitHub Token（可选）

页面右上角可填入 Personal Access Token：

- 只存当前浏览器 `localStorage`，不上传服务器
- 不填也能用，但不认证请求限额低（约 10 次/分钟），频繁搜索容易限流
- 建议用 fine-grained token，只给公开仓库只读权限即可

---

## 💻 本地运行

前端需要读取 JSON 文件，用本地 HTTP 服务打开，不要直接双击 `index.html`：

```bash
cd github-trending-zh
python3 -m http.server 8000
# 打开 http://localhost:8000
```

生成榜单数据：

```bash
python3 scripts/generate_trending.py --output data/trending.json
python3 scripts/generate_trending.py --dry-run    # 只看查询，不联网
python3 scripts/generate_trending.py --limit 1    # 只调试一个分类
```

---

## ⚠️ 已知限制

- 本工具的"热门"基于 GitHub Search API 的星标、近期推送和热度分计算，**不等同于 GitHub 官方 Trending**。
- 翻译走公开接口，有频率限制；README 默认只翻译前 12000 字符，可切换原文。
- 分类榜单每 6 小时更新一次，不是秒级实时。
- README 渲染依赖 CDN 的 `marked` / `DOMPurify`，CDN 不可用时降级为纯文本。
- 应用商店只提供下载链接，不托管、不审核安装包，文件安全性由上游作者负责。

---

## 📄 License

[MIT](LICENSE) — 自由使用、修改、商用，记得保留署名。

<div align="center">

**如果这个项目帮到了你，点个 ⭐ Star 让更多人看到。**

</div>
