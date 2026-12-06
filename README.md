# GitHub 中文雷达

一个可以直接放进你自己 GitHub 仓库、用 **GitHub Pages** 打开的轻量级工具。它可以：

- 🔍 **搜索 GitHub 项目**：关键词、语言、Topic、最少星标、排序。
- 🧠 **搜索技能 / 开发者**：GitHub 没有独立“技能”实体，因此把技能理解为开发者 Bio / 用户名与仓库 Topic，分别搜索用户和相关项目。
- 🔥 **热门分类榜单**：AI、Web 前端、后端、移动端、DevOps、数据库、安全、CLI 等 8 个分类，支持「星标榜 / 近期活跃 / 综合热度」三种视图。
- ⏱ **自动更新**：GitHub Actions 每 6 小时抓取一次 GitHub Search API，生成 `data/trending.json` 并提交；页面端每 10 分钟检查一次更新，也可以手动“立即刷新”。
- 🇨🇳 **一键中文化**：项目描述、开发者 Bio、Topic、README 按需翻译为中文；项目名和用户名保留原文，避免误译。翻译结果在浏览器本地缓存。

> GitHub 官方没有 Trending API，本工具的“热门”是基于 Search API 的星标、近期推送时间与热度分计算得出，适合做发现与浏览，不等同于 GitHub 官方 Trending 页面。

---

## 目录结构

```text
.
├── index.html                     # 页面入口
├── styles.css                     # 样式
├── app.js                         # 前端逻辑：搜索、榜单、翻译、详情
├── config.json                    # 分类、刷新频率、Topic 中文词典
├── data/trending.json             # Actions 生成的榜单数据（初始为占位）
├── scripts/generate_trending.py   # 生成榜单数据的 Python 脚本
├── .github/workflows/
│   └── update-trending.yml        # 定时更新工作流
└── README.md
```

---

## 放到你自己的 GitHub 账号

1. 把本项目 **Fork** 到你的账号，或用它作为模板新建仓库。
2. 进入仓库 `Settings → Pages`：
   - Build and deployment → Source 选择 **Deploy from a branch**
   - Branch 选择 `main` / `root`，保存。
3. 进入 `Settings → Actions → General → Workflow permissions`：
   - 选择 **Read and write permissions**，保存。
   - 这样工作流才能把生成的 `data/trending.json` 提交回仓库。
4. 打开 `Actions` 标签，找到 **Update GitHub Trending ZH**，点击 **Run workflow** 手动跑一次。
5. 等 Pages 部署完成，访问 `https://<你的用户名>.github.io/<仓库名>/`。

之后工作流会每 6 小时自动更新一次榜单数据。

---

## 本地运行

因为前端需要读取 `config.json` 和 `data/trending.json`，建议用本地 HTTP 服务打开，而不是直接双击 `index.html`：

```bash
cd github-trending-zh
python3 -m http.server 8000
```

然后访问 <http://localhost:8000>。

生成一次榜单数据：

```bash
python3 scripts/generate_trending.py --output data/trending.json
```

只看会生成哪些查询、不发起网络请求：

```bash
python3 scripts/generate_trending.py --dry-run
```

只调试一个分类：

```bash
python3 scripts/generate_trending.py --limit 1 --output data/trending.json
```

---

## GitHub Token（可选）

页面右上角可以填入 GitHub Personal Access Token：

- 只保存在当前浏览器 `localStorage`，不会上传到任何服务器。
- 不填也能用，但 GitHub Search API 未认证请求限额较低（约 10 次/分钟），容易触发限流。
- 填入后建议使用 **fine-grained token**，只给公开仓库只读权限即可。
- GitHub Actions 中使用的是仓库自带的 `${{ secrets.GITHUB_TOKEN }}`，你不需要额外创建 Secret。

---

## 自定义分类和翻译词典

编辑 `config.json`：

```json
{
  "refreshMinutes": 10,
  "trending": {
    "perCategory": 10,
    "recentDays": 30,
    "minStars": 50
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

改完后重新运行一次 Actions 即可生效。前端在 `config.json` 读取失败时会使用内置默认配置。

---

## 已知限制

- 翻译使用公开接口并受其频率限制；超长 README 默认只翻译前 **12000** 字符，可切换查看原文。
- 如果翻译服务不可用，页面会显示英文原文并降级处理，不影响搜索和榜单。
- 分类榜单依赖 GitHub Search API，无法做到秒级“实时”；当前方案是 **每 6 小时生成 + 页面端定时检查**。
- README 渲染使用 CDN 上的 `marked` 与 `DOMPurify`；CDN 不可用时降级为纯文本展示。

---

## License

MIT
