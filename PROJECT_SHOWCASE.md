# GitHub 中文雷达 · 项目说明（作品集版）

> 一个把「GitHub 搜索 + 热门榜单 + 项目信息中文化」做成免费在线工具的实战项目。

## 一句话介绍

**GitHub 中文雷达** 是一个纯前端 + GitHub Actions 的轻量级工具：可以搜索 GitHub 项目与技能、查看 8 大热门分类的实时榜单，并把项目描述、开发者简介、Topic 和 README 按需翻译成中文。整个项目托管在 GitHub Pages，零服务器成本。

## 仓库信息

| 项目 | 内容 |
|---|---|
| 源码仓库 | https://github.com/starwk2026/Githubtrend |
| 在线演示 | https://starwk2026.github.io/Githubtrend/ |
| 许可证 | MIT |
| 技术形态 | 静态站点 + 定时数据生成 |

---

## 为什么做这个

GitHub 上每天都有大量优质项目，但有两个痛点：

1. **发现成本高**：官方 Trending 只有页面、没有公开 API，分类也不够细。
2. **语言门槛**：项目描述、README 大多是英文，快速筛选时很费劲。

这个项目用 GitHub Search API 自己构造分类榜单，再用公开翻译接口做按需中文化，最后靠 Pages + Actions 做到「打开即用、自动更新、不用维护服务器」。

---

## 项目亮点

- **零服务器**：前端静态托管在 GitHub Pages；数据由 GitHub Actions 定时生成并提交回仓库。
- **自动更新**：每 6 小时抓取一次 GitHub，页面端每 10 分钟检查更新，支持手动「立即刷新」。
- **8 大分类榜单**：AI、Web 前端、后端、移动端、DevOps、数据库、安全、CLI，支持星标榜 / 近期活跃 / 综合热度三种视图。
- **技能搜索**：GitHub 没有独立“技能”字段，这里把技能理解为开发者 Bio / 用户名 + 仓库 Topic，分别搜索用户和项目。
- **按需中文化**：描述、Bio、Topic、README 自动翻译；项目名和用户名保留原文，避免误译；翻译结果浏览器本地缓存。
- **安全可控**：GitHub Token 只存在浏览器 `localStorage`，不上传服务器；README 渲染经过 DOMPurify 过滤。

---

## 功能一览

| 模块 | 说明 |
|---|---|
| 项目搜索 | 关键词、语言、Topic、最少星标、排序方式 |
| 技能搜索 | 相关开发者 + 相关项目，双结果区 |
| 热门榜单 | 分类 × 3 种榜单视图，Top 10 带热度条；千星硬门槛 + 第 10 名不足 1k 自动剔除分类，只留真正热门 |
| Skill 周榜 | GitHub Skill 涨星周榜 12.6，10 个项目与用法说明 |
| 应用商店 | 精选 24 款可安装开源应用，实时拉取最新 Release，按平台智能推荐安装包，5 种镜像加速下载（灵感来自 Komi Store） |
| 项目详情 | 中文摘要、中文 README / 原文切换、复制摘要、跳转 GitHub |
| 自动更新 | Actions cron + 页面轮询 + 手动刷新 |
| 配置化 | 分类、刷新频率、翻译词典都在 `config.json` |

---

## 技术架构

```mermaid
flowchart LR
    A[GitHub Search API] -->|定时抓取| B[GitHub Actions]
    B -->|生成 JSON| C[data/trending.json]
    C -->|提交回仓库| D[(GitHub 仓库)]
    D -->|Pages 发布| E[前端页面]
    E -->|按需翻译| F[翻译接口]
    F -->|结果缓存| G[浏览器 localStorage]
    E --> H[用户]
```

## 技术栈

- **前端**：原生 HTML / CSS / JavaScript，无构建步骤
- **数据**：GitHub REST Search API
- **自动化**：GitHub Actions（cron 每 6 小时 + 手动触发）
- **托管**：GitHub Pages
- **翻译**：公开翻译接口 + 本地缓存
- **安全**：DOMPurify 过滤 Markdown，Token 仅本地保存

---

## 目录结构

```text
.
├── index.html                     # 页面入口
├── styles.css                     # 样式
├── app.js                         # 搜索 / 榜单 / 翻译 / 详情逻辑
├── config.json                    # 分类、刷新频率、Topic 中文词典
├── data/trending.json             # Actions 生成的榜单数据
├── data/skill-weekly.json         # GitHub Skill 涨星周榜静态快照
├── data/store-apps.json           # 应用商店精选目录
├── scripts/generate_trending.py   # 无第三方依赖的数据生成脚本
├── .github/workflows/
│   └── update-trending.yml        # 定时更新工作流
├── README.md                      # 部署与使用文档
└── LICENSE                        # MIT
```

---

## 本地运行

```bash
unzip github-trending-zh.zip
cd github-trending-zh
python3 -m http.server 8000
```

打开 <http://localhost:8000>。

生成一次榜单数据：

```bash
python3 scripts/generate_trending.py --output data/trending.json
```

---

## 部署到自己账号

1. 用本项目新建仓库（或上传全部文件到已有仓库）。
2. `Settings → Pages` → Source 选 `main / root`。
3. `Settings → Actions → General → Workflow permissions` → 选 **Read and write permissions**。
4. `Actions` → **Update GitHub Trending ZH** → **Run workflow**。
5. 访问 `https://<用户名>.github.io/<仓库名>/`。

---

## 我在这个项目里做的事

- 设计并实现纯前端单页应用，完成搜索、榜单、详情抽屉与中文化交互。
- 使用 GitHub Search API 构造分类查询，将多 Topic / 语言拆成 OR 合并查询（规避空格 = AND 导致搜不到高星项目的问题），设计星标 / 活跃 / 热度三种排名逻辑。
- 设定千星硬门槛与「第 10 名不足 1k 不算热门」的校验规则，自动剔除不够格的分类，保证榜单含金量。
- 编写无第三方依赖的 Python 脚本，通过 Actions 定时生成数据并提交回仓库，实现无服务器自动更新。
- 实现按需翻译与浏览器本地缓存，兼顾翻译质量与接口频率限制。
- 配置 GitHub Pages 与 Actions 权限，让项目可以直接公开访问。

---

## 后续可扩展

- 增加更多分类与自定义查询
- 接入用户自己的翻译 API，提升稳定性
- 增加收藏 / 本地标注功能
- 用 GitHub Issues 或数据库做反馈与统计
- 做成浏览器扩展或 CLI 工具

---

## 相关链接

- [在线演示](https://starwk2026.github.io/Githubtrend/)
- [源码仓库](https://github.com/starwk2026/Githubtrend)
- [使用说明](README.md)

MIT License © 2026
