'use strict';

/* GitHub 中文雷达 —— 纯前端逻辑
 * 依赖：GitHub REST API、公开翻译接口、marked + DOMPurify（CDN，失败时降级为纯文本）
 */

const GH_API = 'https://api.github.com';
const TOKEN_KEY = 'gzh_token';
const MIRROR_KEY = 'gzh_store_mirror';
const PLATFORM_KEY = 'gzh_store_platform';
const CACHE_PREFIX = 'gzh_translate_';
const MAX_README_CHARS = 12000;

/* 应用商店：镜像加速源（与 Komi Store BundledMirrors 同源的思路） */
const STORE_MIRRORS = [
  { id: 'direct', name: 'GitHub 直连', template: null },
  { id: 'ghfast', name: 'ghfast.top', template: 'https://ghfast.top/{url}' },
  { id: 'ghproxy', name: 'gh-proxy.com', template: 'https://gh-proxy.com/{url}' },
  { id: 'moeyy', name: 'github.moeyy.xyz', template: 'https://github.moeyy.xyz/{url}' },
  { id: 'ghps', name: 'ghps.cc', template: 'https://ghps.cc/{url}' }
];

/* 各平台安装包优先级（借鉴 Komi Store AssetSelector：扩展名 > 稳定性 > 架构） */
const ASSET_RULES = {
  windows: { label: 'Windows', exts: ['.msi', '.exe', '.zip'] },
  macos: { label: 'macOS', exts: ['.dmg', '.pkg'] },
  linux: { label: 'Linux', exts: ['.appimage', '.deb', '.tar.gz'] },
  android: { label: 'Android', exts: ['.apk'] },
  desktop: { label: '桌面端', exts: ['.msi', '.exe', '.dmg', '.appimage', '.deb'] }
};

const DEFAULT_CONFIG = {
  version: 1,
  refreshMinutes: 10,
  trending: { perCategory: 10, recentDays: 30, minStars: 50 },
  categories: [
    { id: 'ai', name: 'AI / 大模型', icon: '🤖', topics: ['ai', 'llm', 'machine-learning', 'generative-ai'], languages: ['Python'] },
    { id: 'web', name: 'Web 前端', icon: '🌐', topics: ['frontend', 'react', 'vue', 'javascript'], languages: ['JavaScript', 'TypeScript'] },
    { id: 'backend', name: '后端 / API', icon: '⚙️', topics: ['backend', 'api', 'microservices', 'nodejs'], languages: ['Go', 'Java', 'Rust'] },
    { id: 'mobile', name: '移动端', icon: '📱', topics: ['android', 'ios', 'flutter', 'react-native'], languages: ['Kotlin', 'Swift', 'Dart'] },
    { id: 'devops', name: 'DevOps / 云原生', icon: '☁️', topics: ['devops', 'kubernetes', 'docker', 'ci-cd'], languages: [] },
    { id: 'database', name: '数据库 / 存储', icon: '🗄️', topics: ['database', 'postgresql', 'redis', 'sqlite'], languages: [] },
    { id: 'security', name: '安全 / 渗透', icon: '🛡️', topics: ['security', 'pentest', 'cybersecurity', 'ctf'], languages: [] },
    { id: 'tools', name: '效率工具 / CLI', icon: '🧰', topics: ['cli', 'terminal', 'productivity', 'tool'], languages: ['Rust', 'Go'] }
  ],
  topicTranslations: {
    ai: '人工智能', llm: '大语言模型', 'machine-learning': '机器学习', 'deep-learning': '深度学习',
    'generative-ai': '生成式 AI', frontend: '前端', backend: '后端', api: '接口',
    react: 'React', vue: 'Vue', javascript: 'JavaScript', typescript: 'TypeScript',
    nodejs: 'Node.js', android: '安卓', ios: 'iOS', flutter: 'Flutter',
    'react-native': 'React Native', devops: 'DevOps', kubernetes: 'Kubernetes', docker: 'Docker',
    'ci-cd': '持续集成/持续部署', database: '数据库', postgresql: 'PostgreSQL', redis: 'Redis',
    sqlite: 'SQLite', security: '安全', pentest: '渗透测试', cybersecurity: '网络安全',
    ctf: 'CTF 竞赛', cli: '命令行工具', terminal: '终端', productivity: '效率工具', tool: '工具'
  }
};

const DEFAULT_SKILL_WEEKLY = {
  title: 'GitHub Skill 涨星周榜 · 12.6',
  items: [
    { name: 'Orca', starGain: 14014, tag: '并行工作区', usage: '开两个工作区，一边改报名页，一边查空表单。需要有 Orca、Git 项目和兼容的 AI 助手。' },
    { name: 'REA', starGain: 8803, tag: '离线版本对比', usage: '用自己的两个离线版本做同一组操作。关掉侧栏再打开，看新版是否还留在「收藏」。' },
    { name: 'Forma', starGain: 7925, tag: '3D 建模', usage: '给出孔位尺寸，在理线支架的底板加一个固定孔，再导出 GLB 三维模型。打样前核对孔径和位置。' },
    { name: 'Superpowers', starGain: 5821, tag: '需求澄清 / TDD', usage: '一句「加个取消报名」，先问清取消后名额怎么退。本例写成「余位从 0 回到 1」，留给后续测试。' },
    { name: 'Matt Pocock Skills', starGain: 5470, tag: '原型设计', usage: '筛选放上面还是左边？做两个可点的原型，分别试着筛出「待处理」。' },
    { name: 'Firecrawl', starGain: 5267, tag: '网页正文提取', usage: '给应用接上网页正文提取，把公开配送问答转成 Markdown 文本。官方托管接口需要密钥，取完回原页核对小标题和正文。' },
    { name: 'ECC', starGain: 4889, tag: '构建 / 测试', usage: '改完预约页，跑构建、类型检查和测试。验收报告按实际结果写；构建过了、类型检查失败，先暂缓提交。' },
    { name: 'Ponytail', starGain: 4801, tag: '最小代码 / 导航', usage: '导航只有「首页」「报名」两个固定入口时，看看能否直接写链接。改完再把两个入口各点一遍。' },
    { name: 'Diagram Design', starGain: 4739, tag: '流程图 / 规则', usage: '把报名规则画出来：资料齐就审核，资料不齐就补完再交。看图能找到回退路线。' },
    { name: 'AutoClip', starGain: 4420, tag: '视频剪辑 / 字幕', usage: '从授权长访谈里挑候选片段，做带字幕的竖屏稿。导出前看一遍人脸裁切、字幕和上下文。' }
  ]
};

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  config: DEFAULT_CONFIG,
  trending: null,
  skillWeekly: null,
  storeCatalog: null,
  storeActiveCategory: 'all',
  storeSearch: '',
  storeReleases: new Map(),
  activeCategory: null,
  trendMode: 'top',
  searchMode: 'repos',
  detailRepo: null,
  detailZhDesc: '',
  readmeOriginal: '',
  readmeTranslated: '',
  readmeShown: 'zh',
  translationCache: new Map()
};

const $ = (id) => document.getElementById(id);
const els = {};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  els.tokenInput = $('tokenInput');
  els.saveTokenBtn = $('saveTokenBtn');
  els.clearTokenBtn = $('clearTokenBtn');
  els.searchForm = $('searchForm');
  els.keywordInput = $('keywordInput');
  els.languageInput = $('languageInput');
  els.topicInput = $('topicInput');
  els.minStarsInput = $('minStarsInput');
  els.sortSelect = $('sortSelect');
  els.searchHint = $('searchHint');
  els.searchResults = $('searchResults');
  els.categoryChips = $('categoryChips');
  els.trendingStatus = $('trendingStatus');
  els.trendingResults = $('trendingResults');
  els.refreshTrendingBtn = $('refreshTrendingBtn');
  els.detailModal = $('detailModal');
  els.detailHeader = $('detailHeader');
  els.toggleReadmeBtn = $('toggleReadmeBtn');
  els.copySummaryBtn = $('copySummaryBtn');
  els.openGithubBtn = $('openGithubBtn');
  els.readmeContainer = $('readmeContainer');
  els.toastContainer = $('toastContainer');
  els.skillWeeklyTitle = $('skillWeeklyTitle');
  els.skillWeeklyResults = $('skillWeeklyResults');
  els.storeMirrorSelect = $('storeMirrorSelect');
  els.storeProbeBtn = $('storeProbeBtn');
  els.storeProbeResult = $('storeProbeResult');
  els.storePlatformSelect = $('storePlatformSelect');
  els.storeSearchInput = $('storeSearchInput');
  els.storeChips = $('storeChips');
  els.storeResults = $('storeResults');
  els.storeModal = $('storeModal');
  els.storeModalTitle = $('storeModalTitle');
  els.storeModalMeta = $('storeModalMeta');
  els.storeReleaseBody = $('storeReleaseBody');
  els.storeOpenRepoBtn = $('storeOpenRepoBtn');

  els.tokenInput.value = state.token;

  bindUI();
  await loadConfig();
  await loadSkillWeekly();
  await loadStoreCatalog();

  renderCategoryChips();
  await loadTrending({ force: false });

  const minutes = Math.max(1, Number(state.config.refreshMinutes) || 10);
  setInterval(() => loadTrending({ force: false }), minutes * 60 * 1000);
}

function bindUI() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === tab.dataset.tab + 'Panel');
      });
    });
  });

  document.querySelectorAll('.subtab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.trendMode = tab.dataset.trendMode;
      document.querySelectorAll('.subtab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderTrending();
    });
  });

  document.querySelectorAll('input[name="searchMode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      state.searchMode = radio.value;
      els.keywordInput.placeholder = state.searchMode === 'repos'
        ? '关键词，例如：llm、react、kubernetes'
        : '技能关键词，例如：python、react、kubernetes';
    });
  });

  els.searchForm.addEventListener('submit', handleSearch);

  els.saveTokenBtn.addEventListener('click', () => {
    state.token = els.tokenInput.value.trim();
    if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
    else localStorage.removeItem(TOKEN_KEY);
    toast(state.token ? 'Token 已保存到本机浏览器' : 'Token 已清除', 'success');
    loadTrending({ force: true });
  });

  els.clearTokenBtn.addEventListener('click', () => {
    els.tokenInput.value = '';
    state.token = '';
    localStorage.removeItem(TOKEN_KEY);
    toast('Token 已清除', 'success');
    loadTrending({ force: true });
  });

  els.refreshTrendingBtn.addEventListener('click', () => loadTrending({ force: true }));

  els.toggleReadmeBtn.addEventListener('click', () => {
    state.readmeShown = state.readmeShown === 'zh' ? 'original' : 'zh';
    renderReadme();
  });

  els.copySummaryBtn.addEventListener('click', async () => {
    const text = state.detailZhDesc || state.detailRepo?.description || '';
    if (!text) {
      toast('该项目暂无可复制的中文摘要', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('中文摘要已复制', 'success');
    } catch (_) {
      toast('复制失败，请手动选择文本', 'error');
    }
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', closeDetail);
  });

  document.querySelectorAll('[data-close-store]').forEach((el) => {
    el.addEventListener('click', closeStoreDetail);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.detailModal.classList.contains('hidden')) closeDetail();
    if (!els.storeModal.classList.contains('hidden')) closeStoreDetail();
  });

  els.storeMirrorSelect.addEventListener('change', () => {
    state.storeMirror = els.storeMirrorSelect.value;
    localStorage.setItem(MIRROR_KEY, state.storeMirror);
    if (state.storeOpenRepo) renderStoreDetail(state.storeOpenRepo);
  });

  els.storePlatformSelect.addEventListener('change', () => {
    state.storePlatform = els.storePlatformSelect.value;
    localStorage.setItem(PLATFORM_KEY, state.storePlatform);
    if (state.storeOpenRepo) renderStoreDetail(state.storeOpenRepo);
  });

  els.storeProbeBtn.addEventListener('click', probeMirrors);

  els.storeSearchInput.addEventListener('input', () => {
    state.storeSearch = els.storeSearchInput.value.trim().toLowerCase();
    renderStore();
  });
}

/* ---------------- 配置与数据 ---------------- */

async function loadConfig() {
  try {
    const response = await fetch('config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('config.json 不可用');
    const data = await response.json();
    if (data && Array.isArray(data.categories) && data.categories.length) {
      state.config = data;
    }
  } catch (_) {
    // 使用内置默认配置，保证 file:// 或静态部署异常时仍可用
  }
}

async function loadSkillWeekly() {
  try {
    const response = await fetch('data/skill-weekly.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('skill-weekly.json 不可用');
    const data = await response.json();
    if (data && Array.isArray(data.items) && data.items.length) {
      state.skillWeekly = data;
    }
  } catch (_) {
    state.skillWeekly = DEFAULT_SKILL_WEEKLY;
  }
  renderSkillWeekly();
}

function renderSkillWeekly() {
  const data = state.skillWeekly || DEFAULT_SKILL_WEEKLY;
  els.skillWeeklyTitle.textContent = data.title || 'GitHub Skill 涨星周榜';
  els.skillWeeklyResults.innerHTML = data.items.map((item, index) => skillWeeklyCardHtml(item, index)).join('');
}

function skillWeeklyCardHtml(item, index) {
  const searchUrl = 'https://github.com/search?q=' + encodeURIComponent(item.name) + '&type=repositories';
  return '<article class="repo-card skill-card">' +
    '<div class="rank-number">#' + (index + 1) + '</div>' +
    '<h3 class="card-title">' + esc(item.name) + '</h3>' +
    '<div class="badges">' +
      '<span class="badge stars">↑ ' + formatNumber(item.starGain) + ' 星</span>' +
      (item.tag ? '<span class="badge lang">' + esc(item.tag) + '</span>' : '') +
    '</div>' +
    '<p class="card-desc">' + esc(item.usage) + '</p>' +
    '<div class="card-footer">' +
      '<span>本周新增 Star</span>' +
      '<a class="link-btn" href="' + esc(searchUrl) + '" target="_blank" rel="noopener">在 GitHub 搜索 ↗</a>' +
    '</div>' +
  '</article>';
}

/* ---------------- 应用商店 ---------------- */

const STORE_CATEGORIES_FALLBACK = [
  { id: 'all', name: '全部', icon: '🏬' },
  { id: 'featured', name: '精选推荐', icon: '⭐' },
  { id: 'desktop', name: '桌面工具', icon: '🖥️' },
  { id: 'media', name: '媒体影音', icon: '🎬' },
  { id: 'dev', name: '开发运维', icon: '🧑‍💻' },
  { id: 'mobile', name: '移动端', icon: '📱' }
];

const STORE_APPS_FALLBACK = [
  { repo: 'komi-store/komi-store', name: 'Komi Store', icon: '🛍️', category: 'featured', desc: 'GitHub 开源应用商店本体，聚合 GitHub / Codeberg / Forgejo 的 Releases，一键安装，多镜像竞速下载。', platforms: ['windows', 'macos', 'linux', 'android'] },
  { repo: 'localsend/localsend', name: 'LocalSend', icon: '📤', category: 'featured', desc: '跨设备局域网传文件，无需网络和账号，AirDrop 的开源平替。', platforms: ['windows', 'macos', 'linux', 'android'] },
  { repo: 'agalwood/Motrix', name: 'Motrix', icon: '⬇️', category: 'desktop', desc: '全能下载器，支持 HTTP、BT、磁力链，多线程加速。', platforms: ['windows', 'macos', 'linux'] },
  { repo: 'obsproject/obs-studio', name: 'OBS Studio', icon: '🎥', category: 'media', desc: '直播与录屏行业标准，开源免费。', platforms: ['windows', 'macos', 'linux'] },
  { repo: 'jellyfin/jellyfin', name: 'Jellyfin', icon: '🍿', category: 'media', desc: '免费开源的家庭影音服务器，电影剧集音乐统一管理。', platforms: ['windows', 'macos', 'linux', 'android'] },
  { repo: 'laurent22/joplin', name: 'Joplin', icon: '🗒️', category: 'desktop', desc: '开源笔记应用，Markdown 编辑、端到端加密同步。', platforms: ['windows', 'macos', 'linux', 'android'] },
  { repo: 'derailed/k9s', name: 'K9s', icon: '☸️', category: 'dev', desc: 'Kubernetes 终端管理面板，键指如飞地管理集群资源。', platforms: ['windows', 'macos', 'linux'] },
  { repo: 'ente-io/ente', name: 'Ente Photos', icon: '🖼️', category: 'mobile', desc: '端到端加密相册，开源的 Google Photos 替代。', platforms: ['android', 'desktop'] }
];

async function loadStoreCatalog() {
  try {
    const response = await fetch('data/store-apps.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('store-apps.json 不可用');
    const data = await response.json();
    if (!data || !Array.isArray(data.apps) || !data.apps.length) throw new Error('数据为空');
    state.storeCatalog = {
      categories: Array.isArray(data.categories) && data.categories.length ? data.categories : STORE_CATEGORIES_FALLBACK,
      apps: data.apps
    };
  } catch (_) {
    state.storeCatalog = { categories: STORE_CATEGORIES_FALLBACK, apps: STORE_APPS_FALLBACK };
  }
  initStoreControls();
  renderStore();
}

function initStoreControls() {
  state.storeMirror = localStorage.getItem(MIRROR_KEY) || 'direct';
  state.storePlatform = localStorage.getItem(PLATFORM_KEY) || 'auto';

  els.storeMirrorSelect.innerHTML = STORE_MIRRORS.map((mirror) =>
    '<option value="' + esc(mirror.id) + '">' + esc(mirror.name) + '</option>'
  ).join('');
  els.storeMirrorSelect.value = state.storeMirror;

  const detected = detectPlatform();
  els.storePlatformSelect.innerHTML =
    '<option value="auto">自动（' + esc(detected.label) + '）</option>' +
    Object.keys(ASSET_RULES).map((os) =>
      '<option value="' + esc(os) + '">' + esc(ASSET_RULES[os].label) + '</option>'
    ).join('');
  els.storePlatformSelect.value = state.storePlatform;

  const categories = state.storeCatalog.categories;
  els.storeChips.innerHTML = categories.map((category) =>
    '<button class="chip' + (category.id === state.storeActiveCategory ? ' active' : '') +
    '" data-store-category="' + esc(category.id) + '" type="button">' +
    esc((category.icon || '') + ' ' + category.name) + '</button>'
  ).join('');

  els.storeChips.querySelectorAll('[data-store-category]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.storeActiveCategory = chip.dataset.storeCategory;
      els.storeChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderStore();
    });
  });
}

function detectPlatform() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return { os: 'android', arch: 'arm64', label: 'Android' };
  if (/Windows/i.test(ua)) return { os: 'windows', arch: /arm/i.test(ua) ? 'arm64' : 'x64', label: 'Windows' };
  if (/Mac OS X|Macintosh/i.test(ua)) return { os: 'macos', arch: 'x64', label: 'macOS' };
  if (/Linux/i.test(ua)) return { os: 'linux', arch: 'x64', label: 'Linux' };
  return { os: 'windows', arch: 'x64', label: 'Windows' };
}

function effectivePlatform() {
  if (state.storePlatform && state.storePlatform !== 'auto') return state.storePlatform;
  return detectPlatform().os;
}

function renderStore() {
  const apps = state.storeCatalog.apps;
  const keyword = state.storeSearch;
  const filtered = apps.filter((app) => {
    const categoryOk = state.storeActiveCategory === 'all' || app.category === state.storeActiveCategory;
    if (!categoryOk) return false;
    if (!keyword) return true;
    return (app.name + ' ' + app.repo + ' ' + app.desc).toLowerCase().includes(keyword);
  });

  if (!filtered.length) {
    els.storeResults.innerHTML = '<div class="empty-state">没有匹配的应用，换个关键词试试。</div>';
    return;
  }

  els.storeResults.innerHTML = filtered.map((app) => storeCardHtml(app)).join('');
  els.storeResults.querySelectorAll('[data-store-repo]').forEach((card) => {
    card.addEventListener('click', () => {
      const app = filtered.find((a) => a.repo === card.dataset.storeRepo);
      if (app) openStoreDetail(app);
    });
  });
}

function storeCardHtml(app) {
  return '<article class="repo-card store-card" data-store-repo="' + esc(app.repo) + '">' +
    '<div class="store-icon">' + esc(app.icon || '📦') + '</div>' +
    '<h3 class="card-title">' + esc(app.name) + '</h3>' +
    '<div class="badges">' +
      (app.platforms || []).map((p) => '<span class="badge lang">' + esc(ASSET_RULES[p] ? ASSET_RULES[p].label : p) + '</span>').join('') +
    '</div>' +
    '<p class="card-desc">' + esc(app.desc) + '</p>' +
    '<div class="card-footer">' +
      '<span>' + esc(app.repo) + '</span>' +
      '<span class="link-btn">查看最新版本 →</span>' +
    '</div>' +
  '</article>';
}

function closeStoreDetail() {
  els.storeModal.classList.add('hidden');
  state.storeOpenRepo = null;
}

function applyMirror(url) {
  const mirror = STORE_MIRRORS.find((m) => m.id === state.storeMirror) || STORE_MIRRORS[0];
  if (!mirror.template) return url;
  return mirror.template.replace('{url}', url);
}

async function openStoreDetail(app) {
  els.storeModal.classList.remove('hidden');
  els.storeModalTitle.textContent = app.icon + ' ' + app.name;
  els.storeModalMeta.textContent = app.repo + ' · ' + app.desc;
  els.storeOpenRepoBtn.href = 'https://github.com/' + app.repo;
  els.storeReleaseBody.innerHTML = '<div class="empty-state">正在获取最新版本…</div>';
  state.storeOpenRepo = app.repo;

  const cached = state.storeReleases.get(app.repo);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < 10 * 60 * 1000) {
    renderStoreDetail(app.repo);
    return;
  }
  try {
    const release = await apiFetch('/repos/' + app.repo + '/releases/latest');
    state.storeReleases.set(app.repo, { fetchedAt: now, release });
    if (state.storeOpenRepo === app.repo) renderStoreDetail(app.repo);
  } catch (error) {
    if (state.storeOpenRepo === app.repo) {
      els.storeReleaseBody.innerHTML =
        '<div class="empty-state">获取失败：' + esc(error.message || '接口限流') +
        '<br/>可稍后重试，或到 GitHub Releases 页面直接下载。</div>' +
        '<p style="text-align:center"><a class="link-btn" target="_blank" rel="noopener" href="https://github.com/' +
        esc(app.repo) + '/releases">打开 Releases 页面 ↗</a></p>';
    }
  }
}

function renderStoreDetail(repo) {
  const entry = state.storeReleases.get(repo);
  if (!entry || !entry.release) return;
  const release = entry.release;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const os = effectivePlatform();

  if (!assets.length) {
    els.storeReleaseBody.innerHTML =
      '<p class="muted">最新版本 ' + esc(release.tag_name || '') + ' 没有附带安装包。</p>' +
      '<p><a class="link-btn" target="_blank" rel="noopener" href="https://github.com/' + esc(repo) + '/releases">查看历史版本 ↗</a></p>';
    return;
  }

  const recommended = pickAsset(assets, os);
  const recommendedName = recommended ? recommended.name : '';
  const others = assets.filter((a) => a.name !== recommendedName);

  const metaHtml =
    '<p class="muted">最新版本：' + esc(release.tag_name || '') +
    ' · 发布于 ' + esc(formatTimestamp(release.published_at)) +
    ' · 当前镜像：' + esc((STORE_MIRRORS.find((m) => m.id === state.storeMirror) || STORE_MIRRORS[0]).name) +
    ' · 目标平台：' + esc(ASSET_RULES[os] ? ASSET_RULES[os].label : os) + '</p>';

  let html = metaHtml;

  if (recommended) {
    html += '<div class="asset-recommend">' +
      '<div class="asset-badge">⭐ 推荐下载</div>' +
      '<a class="btn" href="' + esc(applyMirror(recommended.browser_download_url)) +
      '" target="_blank" rel="noopener" download>' + esc(recommended.name) +
      '（' + formatBytes(recommended.size) + '）</a>' +
      '<p class="muted" style="font-size:12px;margin-top:6px">已按你的平台与镜像加速生成链接；下载次数 ' + formatNumber(recommended.download_count) + '</p>' +
    '</div>';
  }

  if (others.length) {
    html += '<details class="asset-details"><summary>全部文件（' + others.length + '）</summary><div class="asset-list">' +
      others.map((asset) =>
        '<div class="asset-row">' +
          '<span class="asset-name">' + esc(asset.name) + '</span>' +
          '<span class="asset-size">' + formatBytes(asset.size) + '</span>' +
          '<a class="link-btn" href="' + esc(applyMirror(asset.browser_download_url)) +
          '" target="_blank" rel="noopener" download>下载 ↗</a>' +
        '</div>'
      ).join('') +
    '</div></details>';
  }

  html += '<p class="muted" style="font-size:12px;margin-top:12px">镜像加速由社区公共服务提供，链接会拼接在原始下载地址前；若某个镜像失效，换一个即可。文件安全性由上游开发者负责，安装前请自行核对。</p>';

  els.storeReleaseBody.innerHTML = html;
}

/* 借鉴 Komi Store AssetSelector：扩展名 > 稳定版 > 架构匹配 > 体积 */
function pickAsset(assets, os) {
  const rule = ASSET_RULES[os];
  if (!rule) return null;

  const arch = detectPlatform().arch;
  const unstablePattern = /debug|nightly|canary|snapshot|alpha|beta|rc\b|preview/i;

  const scored = assets.map((asset) => {
    const name = asset.name.toLowerCase();
    const extRank = rule.exts.findIndex((ext) => name.endsWith(ext) || name.includes(ext + '.'));
    if (extRank === -1) return null;
    const unstable = unstablePattern.test(name) ? 0 : 1;
    const archRank = arch === 'arm64'
      ? (/aarch64|arm64|arm/.test(name) ? 2 : (/universal|all|x86_64|amd64|x64|noarch/.test(name) ? 1 : 0))
      : (/x86_64|amd64|x64/.test(name) ? 2 : (/universal|all|noarch/.test(name) ? 1 : (/aarch64|arm/.test(name) ? 0 : 1)));
    return { asset, score: extRank * -100 + unstable * 50 + archRank * 10 + Math.min(asset.size || 0, 100 * 1024 * 1024) / 1048576 };
  }).filter(Boolean);

  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0].asset;
}

async function probeMirrors() {
  els.storeProbeBtn.disabled = true;
  els.storeProbeResult.textContent = '测速中…';
  const probeUrl = 'https://raw.githubusercontent.com/octocat/Hello-World/master/README';
  const lines = [];

  for (const mirror of STORE_MIRRORS) {
    const url = mirror.template ? mirror.template.replace('{url}', probeUrl) : probeUrl;
    const start = performance.now();
    let ok = true;
    try {
      await fetch(url, { mode: 'no-cors', cache: 'no-store' });
    } catch (_) {
      ok = false;
    }
    const ms = Math.round(performance.now() - start);
    lines.push(mirror.name + ' ' + (ok ? ms + 'ms' : '不可达'));
  }

  els.storeProbeBtn.disabled = false;
  els.storeProbeResult.textContent = lines.join(' · ');
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  if (state.token) headers.set('Authorization', 'Bearer ' + state.token);

  const response = await fetch(GH_API + path, { ...options, headers });
  if (!response.ok) {
    let message = response.status + ' ' + response.statusText;
    try {
      const body = await response.json();
      if (body && body.message) message += '：' + body.message;
    } catch (_) { /* 忽略解析错误 */ }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function buildRepoQuery(options) {
  const parts = [];
  if (options.keyword) parts.push(options.keyword);
  if (options.language) parts.push('language:' + options.language);
  if (options.topic) parts.push('topic:' + options.topic);
  if (options.minStars && Number(options.minStars) > 0) {
    parts.push('stars:>=' + Math.floor(Number(options.minStars)));
  }
  return parts.join(' ');
}

async function ghSearchRepos(options) {
  const query = buildRepoQuery(options);
  const perPage = options.perPage || 20;
  let path = '/search/repositories?q=' + encodeURIComponent(query) + '&per_page=' + perPage;
  if (options.sort && options.sort !== 'best-match') {
    path += '&sort=' + encodeURIComponent(options.sort) + '&order=desc';
  }
  return apiFetch(path);
}

async function ghSearchUsers(keyword, sort) {
  let path = '/search/users?q=' + encodeURIComponent(keyword) + '&per_page=20';
  if (sort === 'followers') path += '&sort=followers&order=desc';
  return apiFetch(path);
}

async function handleSearch(event) {
  event.preventDefault();

  const keyword = els.keywordInput.value.trim();
  const language = els.languageInput.value.trim();
  const topic = els.topicInput.value.trim();
  const minStars = Number(els.minStarsInput.value) || 0;
  const sort = els.sortSelect.value;

  els.searchHint.textContent = '';
  els.searchResults.innerHTML = '<div class="loading">正在搜索 GitHub…</div>';

  try {
    if (state.searchMode === 'repos') {
      if (!keyword && !language && !topic && !minStars) {
        els.searchResults.innerHTML = '<div class="empty-state">请至少输入一个搜索条件。</div>';
        return;
      }
      const data = await ghSearchRepos({ keyword, language, topic, minStars, sort });
      els.searchHint.textContent = '找到 ' + formatNumber(data.total_count) + ' 个项目，描述会按需翻译为中文。';
      renderRepos(data.items || [], els.searchResults);
      return;
    }

    if (!keyword) {
      els.searchResults.innerHTML = '<div class="empty-state">搜索技能时请输入关键词。</div>';
      return;
    }

    els.searchHint.textContent = '技能 = 开发者资料（Bio / 用户名） + 相关仓库 Topic';
    const userSort = sort === 'followers' ? 'followers' : '';
    const repoSort = sort === 'followers' ? 'stars' : sort;

    const [users, repos] = await Promise.all([
      ghSearchUsers(keyword, userSort),
      ghSearchRepos({ topic: keyword, sort: repoSort, perPage: 12 })
    ]);

    els.searchResults.innerHTML =
      '<h3 style="margin:0 0 10px">相关开发者</h3>' +
      '<div id="userResults" class="results"></div>' +
      '<h3 style="margin:24px 0 10px">相关项目</h3>' +
      '<div id="skillRepoResults" class="results"></div>';

    renderUsers(users.items || [], $('userResults'));
    renderRepos(repos.items || [], $('skillRepoResults'));
  } catch (error) {
    els.searchHint.textContent = '';
    els.searchResults.innerHTML = '<div class="empty-state">搜索失败：' + esc(error.message) + '</div>';
    toast('搜索失败，请检查网络或 Token', 'error');
  }
}

async function loadTrending(options = {}) {
  const force = Boolean(options.force);
  els.trendingStatus.textContent = '正在加载榜单…';

  let data = null;
  try {
    const response = await fetch('data/trending.json?ts=' + Date.now(), { cache: 'no-store' });
    if (response.ok) data = await response.json();
  } catch (_) { /* 使用下面的 API 兜底 */ }

  const generatedAt = data && data.generated_at ? new Date(data.generated_at).getTime() : 0;
  const stale = !generatedAt || Date.now() - generatedAt > 24 * 60 * 60 * 1000;

  if (force || stale || !data || !Array.isArray(data.categories) || !data.categories.length) {
    try {
      data = await fetchTrendingFromApi();
    } catch (error) {
      if (!data) {
        els.trendingResults.innerHTML = '<div class="empty-state">榜单加载失败：' + esc(error.message) + '</div>';
        els.trendingStatus.textContent = '加载失败';
        return;
      }
      els.trendingStatus.textContent = '使用本地缓存数据';
    }
  }

  state.trending = data;
  renderCategoryChips();
  renderTrending();

  const minutes = Math.max(1, Number(state.config.refreshMinutes) || 10);
  const excluded = (data.excludedCategories || []).filter((item) => !item.reason || item.reason === 'not-hot').length;
  const failed = (data.categories || []).filter((item) => item.loadFailed).length;
  els.trendingStatus.textContent =
    '更新于 ' + formatTimestamp(data.generated_at) + ' · 每 ' + minutes + ' 分钟自动检查' +
    (excluded ? ' · 已剔除 ' + excluded + ' 个未达千星门槛的分类' : '') +
    (failed ? ' · ' + failed + ' 个分类加载失败（限流）' : '');
}

async function fetchTrendingFromApi() {
  const now = new Date();
  const settings = state.config.trending || {};
  const days = Number(settings.recentDays) || 30;
  const minStars = Number(settings.minStars) || 1000;
  const hotThreshold = Number(settings.hotThreshold) || minStars;
  const perCategory = Number(settings.perCategory) || 10;
  const recentDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const categories = [];
  const excluded = [];

  for (const category of state.config.categories) {
    // 多个 topic/language 必须分别查询再合并（GitHub 空格连接 = AND，会搜不到）
    const terms = [
      ...(category.topics || []).map((topic) => 'topic:' + topic),
      ...(category.languages || []).map((language) => 'language:' + language)
    ];
    // 单个高热度 topic 通常即可凑够 10 条千星项目，限制 3 条避免请求过多超时
    const queries = (terms.length ? terms.slice(0, 3) : ['']).map((term) =>
      (term ? term + ' ' : '') + 'stars:>=' + minStars + ' pushed:>=' + recentDate
    );

    const merged = new Map();
    let succeeded = 0;
    for (const query of queries) {
      const path = '/search/repositories?q=' + encodeURIComponent(query) +
        '&sort=stars&order=desc&per_page=' + perCategory;
      try {
        const response = await apiFetch(path);
        succeeded++;
        for (const repo of (response.items || [])) {
          if (repo.full_name) merged.set(repo.full_name, repo);
        }
      } catch (error) {
        console.warn('分类抓取失败：' + category.id, query, error);
      }
    }

    // 所有查询都失败 = 接口限流/网络问题，不是"不热门"，保留分类并显示"加载失败"而非静默剔除
    if (succeeded === 0) {
      categories.push({
        id: category.id, name: category.name, icon: category.icon || '',
        generated_at: now.toISOString(), top: [], trending: [], loadFailed: true
      });
      continue;
    }

    const ranked = [...merged.values()].sort((a, b) => b.stargazers_count - a.stargazers_count);
    const tenthStars = ranked.length >= perCategory ? ranked[perCategory - 1].stargazers_count : 0;

    // 热门校验：确实拿到数据、但第 10 名不足门槛才算"不热门"，剔除
    if (ranked.length < perCategory || tenthStars < hotThreshold) {
      excluded.push({ id: category.id, name: category.name, tenthStars, reason: 'not-hot' });
      continue;
    }

    const repos = ranked.slice(0, perCategory).map((repo) => mapRepo(repo, now));
    categories.push({
      id: category.id,
      name: category.name,
      icon: category.icon || '',
      generated_at: now.toISOString(),
      top: repos,
      trending: [...repos].sort((a, b) => compareTime(b.pushed_at, a.pushed_at)).slice(0, perCategory)
    });
  }

  return {
    generated_at: now.toISOString(),
    source: 'client-api',
    configVersion: state.config.version,
    hotThreshold,
    excludedCategories: excluded,
    categories
  };
}

function mapRepo(repo, now = new Date()) {
  const copied = {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    owner: {
      login: repo.owner && repo.owner.login,
      avatar_url: repo.owner && repo.owner.avatar_url
    },
    html_url: repo.html_url,
    description: repo.description || '',
    language: repo.language || '',
    topics: repo.topics || [],
    stargazers_count: repo.stargazers_count || 0,
    forks_count: repo.forks_count || 0,
    open_issues_count: repo.open_issues_count || 0,
    pushed_at: repo.pushed_at,
    created_at: repo.created_at,
    default_branch: repo.default_branch || 'main'
  };
  copied.heat_score = computeHeat(copied, now);
  return copied;
}

function computeHeat(repo, now = new Date()) {
  const pushedTime = repo.pushed_at ? new Date(repo.pushed_at).getTime() : now.getTime();
  const days = Math.max(0, (now.getTime() - pushedTime) / (24 * 60 * 60 * 1000));
  const recency = Math.max(0, 30 - days) * 8;
  return Math.round((repo.stargazers_count || 0) + (repo.forks_count || 0) * 2 + recency);
}

/* ---------------- 渲染 ---------------- */

function renderCategoryChips() {
  const categories = state.trending && state.trending.categories && state.trending.categories.length
    ? state.trending.categories
    : state.config.categories;

  if (!state.activeCategory || !categories.some((item) => item.id === state.activeCategory)) {
    state.activeCategory = categories.length ? categories[0].id : null;
  }

  els.categoryChips.innerHTML = categories.map((category) => {
    const active = category.id === state.activeCategory;
    return '<button class="chip' + (active ? ' active' : '') + '" data-cat="' + esc(category.id) + '">' +
      (category.icon ? esc(category.icon) + ' ' : '') + esc(category.name) + '</button>';
  }).join('');

  els.categoryChips.querySelectorAll('.chip').forEach((button) => {
    button.addEventListener('click', () => {
      state.activeCategory = button.dataset.cat;
      renderCategoryChips();
      renderTrending();
    });
  });
}

function renderTrending() {
  const categories = (state.trending && state.trending.categories) || [];
  const category = categories.find((item) => item.id === state.activeCategory) || categories[0];

  if (!category) {
    els.trendingResults.innerHTML = '<div class="empty-state">暂无榜单数据，点击「立即刷新」重试。</div>';
    return;
  }

  if (category.loadFailed) {
    els.trendingResults.innerHTML =
      '<div class="empty-state">该分类暂时加载失败（GitHub 接口限流或网络波动），不是没有热门项目。<br/>请点击「立即刷新」重试，或在右上角填入 GitHub Token 提高限额。</div>';
    return;
  }

  let repos = [];
  if (state.trendMode === 'top') repos = category.top || [];
  else if (state.trendMode === 'trending') repos = category.trending || [];
  else repos = [...(category.top || [])].sort((a, b) => (b.heat_score || 0) - (a.heat_score || 0));

  const maxHeat = Math.max(1, ...repos.map((repo) => repo.heat_score || 0));
  renderRepos(repos, els.trendingResults, { ranked: true, heat: true, heatMax: maxHeat });
}

function renderRepos(repos, container, options = {}) {
  if (!Array.isArray(repos) || !repos.length) {
    container.innerHTML = '<div class="empty-state">暂无数据。</div>';
    return;
  }

  const maxHeat = options.heatMax || Math.max(1, ...repos.map((repo) => repo.heat_score || 0));
  container.innerHTML = repos.map((repo, index) => repoCardHtml(repo, index, options, maxHeat)).join('');

  container.querySelectorAll('[data-repo]').forEach((card) => {
    card.addEventListener('click', (event) => {
      if (event.target.closest('a')) return;
      try {
        openDetail(JSON.parse(card.dataset.repo));
      } catch (_) { /* 忽略损坏的卡片数据 */ }
    });
  });

  hydrateDescriptions(container, repos);
}

function repoCardHtml(repo, index, options, maxHeat) {
  const rank = options.ranked ? '<div class="rank-number">#' + (index + 1) + '</div>' : '';
  const heatBadge = options.heat
    ? '<span class="badge">🔥 热度 ' + formatNumber(repo.heat_score || 0) + '</span>'
    : '';
  const heatBar = options.heat
    ? '<div class="heat-bar"><span style="width:' + Math.round(((repo.heat_score || 0) / maxHeat) * 100) + '%"></span></div>'
    : '';

  const topics = (repo.topics || []).slice(0, 4).map((topic) => {
    const label = (state.config.topicTranslations && state.config.topicTranslations[topic]) || topic;
    return '<span class="badge">#' + esc(label) + '</span>';
  }).join('');

  const avatar = repo.owner && repo.owner.avatar_url
    ? '<img class="avatar" src="' + esc(repo.owner.avatar_url) + '" alt="" loading="lazy" />'
    : '<div class="avatar"></div>';

  return '<article class="repo-card" data-repo="' + esc(JSON.stringify(repo)) + '">' +
    rank +
    '<div class="card-head">' +
      avatar +
      '<div>' +
        '<h3 class="card-title"><a href="' + esc(repo.html_url) + '" target="_blank" rel="noopener">' + esc(repo.full_name) + '</a></h3>' +
        '<div class="card-owner">由 ' + esc(repo.owner && repo.owner.login) + ' 维护</div>' +
      '</div>' +
    '</div>' +
    '<p class="card-desc" data-desc-index="' + index + '">' + esc(repo.description || '暂无描述') + '</p>' +
    '<div class="badges">' +
      '<span class="badge stars">★ ' + formatNumber(repo.stargazers_count) + '</span>' +
      '<span class="badge">⑂ ' + formatNumber(repo.forks_count) + '</span>' +
      (repo.language ? '<span class="badge lang">● ' + esc(repo.language) + '</span>' : '') +
      heatBadge + topics +
    '</div>' +
    '<div class="card-footer">' +
      '<span>' + timeAgo(repo.pushed_at) + '更新</span>' +
      '<div class="card-actions"><button class="link-btn" type="button">查看详情 / 中文 README →</button></div>' +
    '</div>' +
    heatBar +
  '</article>';
}

function renderUsers(users, container) {
  if (!Array.isArray(users) || !users.length) {
    container.innerHTML = '<div class="empty-state">没有找到相关开发者。</div>';
    return;
  }

  container.innerHTML = users.map((user, index) => {
    const avatar = user.avatar_url
      ? '<img class="avatar" src="' + esc(user.avatar_url) + '" alt="" loading="lazy" />'
      : '<div class="avatar"></div>';
    const location = user.location ? '<span class="badge">📍 ' + esc(user.location) + '</span>' : '';

    return '<article class="user-card">' +
      avatar +
      '<div>' +
        '<h3 class="card-title"><a href="' + esc(user.html_url) + '" target="_blank" rel="noopener">' + esc(user.login) + '</a></h3>' +
        '<p class="user-bio" data-bio-index="' + index + '">' + esc(user.bio || '暂无介绍') + '</p>' +
        '<div class="badges">' +
          '<span class="badge">👥 ' + formatNumber(user.followers) + ' 关注者</span>' +
          '<span class="badge">📦 ' + formatNumber(user.public_repos) + ' 个项目</span>' +
          location +
        '</div>' +
      '</div>' +
    '</article>';
  }).join('');

  (async () => {
    for (let i = 0; i < users.length; i += 1) {
      if (!users[i].bio) continue;
      const element = container.querySelector('[data-bio-index="' + i + '"]');
      if (!element) continue;
      const translated = await translateText(users[i].bio);
      if (element.isConnected) element.textContent = translated;
    }
  })();
}

async function hydrateDescriptions(container, repos) {
  for (let i = 0; i < repos.length; i += 1) {
    const repo = repos[i];
    if (!repo.description) continue;
    const element = container.querySelector('[data-desc-index="' + i + '"]');
    if (!element) continue;
    const translated = await translateText(repo.description);
    if (element.isConnected) element.textContent = translated;
  }
}

/* ---------------- 详情 / README ---------------- */

async function openDetail(repo) {
  state.detailRepo = repo;
  state.detailZhDesc = '';
  state.readmeOriginal = '';
  state.readmeTranslated = '';
  state.readmeShown = 'zh';

  els.detailModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  const topics = (repo.topics || []).slice(0, 6).map((topic) => {
    const label = (state.config.topicTranslations && state.config.topicTranslations[topic]) || topic;
    return '<span class="badge">#' + esc(label) + '</span>';
  }).join('');

  els.detailHeader.innerHTML =
    '<h2 id="detailTitle" class="detail-title">' + esc(repo.full_name) + '</h2>' +
    '<div class="detail-meta">' +
      '<span>★ ' + formatNumber(repo.stargazers_count) + '</span>' +
      '<span>⑂ ' + formatNumber(repo.forks_count) + '</span>' +
      (repo.language ? '<span>语言：' + esc(repo.language) + '</span>' : '') +
      '<span>' + timeAgo(repo.pushed_at) + '更新</span>' +
    '</div>' +
    '<div class="badges" style="margin-top:10px">' + topics + '</div>' +
    '<p class="card-desc" id="detailDesc">' + esc(repo.description || '暂无描述') + '</p>';

  els.openGithubBtn.href = repo.html_url || '#';
  els.toggleReadmeBtn.textContent = '显示原文';
  els.readmeContainer.innerHTML = '<div class="loading">正在加载 README…</div>';

  try {
    if (repo.description) {
      state.detailZhDesc = await translateText(repo.description);
      const descEl = $('detailDesc');
      if (descEl && descEl.isConnected) descEl.textContent = state.detailZhDesc;
    }
    await loadReadme(repo);
  } catch (error) {
    els.readmeContainer.innerHTML = '<div class="empty-state">README 加载失败：' + esc(error.message) + '</div>';
  }
}

function closeDetail() {
  els.detailModal.classList.add('hidden');
  document.body.style.overflow = '';
}

async function loadReadme(repo) {
  const owner = repo.owner && repo.owner.login;
  const name = repo.name;
  const branch = encodeURIComponent(repo.default_branch || 'main');
  let text = '';

  if (owner && name) {
    try {
      const response = await fetch('https://raw.githubusercontent.com/' + owner + '/' + name + '/' + branch + '/README.md');
      if (response.ok) text = await response.text();
    } catch (_) { /* 尝试 API 兜底 */ }

    if (!text) {
      try {
        const data = await apiFetch('/repos/' + owner + '/' + name + '/readme');
        if (data && data.content) text = decodeBase64Utf8(data.content);
      } catch (_) { /* 下方统一处理 */ }
    }
  }

  if (!text) {
    els.readmeContainer.innerHTML = '<div class="empty-state">该项目没有 README，或暂时无法读取。</div>';
    return;
  }

  state.readmeOriginal = text;
  const truncated = text.length > MAX_README_CHARS;
  const toTranslate = truncated ? text.slice(0, MAX_README_CHARS) : text;

  els.readmeContainer.innerHTML = '<div class="loading">正在翻译 README，请稍候…</div>';
  state.readmeTranslated = await translateText(toTranslate);

  if (truncated) {
    state.readmeTranslated += '\n\n> 注：README 超过 ' + MAX_README_CHARS +
      ' 字符，仅翻译了前 ' + MAX_README_CHARS + ' 字符，可切换查看原文。';
  }

  state.readmeShown = 'zh';
  renderReadme();
}

function renderReadme() {
  const text = state.readmeShown === 'zh'
    ? (state.readmeTranslated || state.readmeOriginal)
    : state.readmeOriginal;

  if (window.marked && window.DOMPurify) {
    els.readmeContainer.innerHTML = window.DOMPurify.sanitize(window.marked.parse(text || ''));
  } else {
    els.readmeContainer.innerHTML = '';
    const pre = document.createElement('pre');
    pre.textContent = text || '';
    els.readmeContainer.appendChild(pre);
  }

  els.toggleReadmeBtn.textContent = state.readmeShown === 'zh' ? '显示原文' : '显示中文 README';
}

/* ---------------- 翻译 ---------------- */

async function translateText(text, target = 'zh-CN') {
  if (!text) return '';
  const source = String(text).trim();
  if (!source) return '';
  if (isMostlyChinese(source)) return source;

  const cacheKey = target + '::' + source;
  const cached = cacheGet(cacheKey);
  if (cached !== null) return cached;

  const chunks = splitForTranslation(source, 650);
  const results = [];

  for (const chunk of chunks) {
    try {
      results.push(await translateChunk(chunk, target));
    } catch (_) {
      results.push(chunk);
    }
  }

  const translated = results.join('\n');
  cacheSet(cacheKey, translated);
  return translated;
}

async function translateChunk(text, target) {
  const googleUrl = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' +
    encodeURIComponent(target) + '&dt=t&q=' + encodeURIComponent(text);

  try {
    const response = await fetch(googleUrl);
    if (response.ok) {
      const data = await response.json();
      const pieces = Array.isArray(data && data[0])
        ? data[0].map((item) => (item && item[0]) || '').join('')
        : '';
      if (pieces.trim()) return decodeEntities(pieces);
    }
  } catch (_) { /* 尝试备用接口 */ }

  const memoryUrl = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) +
    '&langpair=' + encodeURIComponent('en|' + target);
  const response = await fetch(memoryUrl);
  if (!response.ok) throw new Error('翻译服务暂不可用');

  const data = await response.json();
  const translated = data && data.responseData && data.responseData.translatedText;
  if (!translated) throw new Error('翻译结果为空');
  return decodeEntities(translated);
}

function splitForTranslation(text, maxLength) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const chunks = [];
  let current = '';

  const flush = () => {
    if (current) {
      chunks.push(current);
      current = '';
    }
  };

  lines.forEach((line) => {
    if (line.length > maxLength) {
      flush();
      for (let i = 0; i < line.length; i += maxLength) {
        chunks.push(line.slice(i, i + maxLength));
      }
    } else if (!current) {
      current = line;
    } else if ((current + '\n' + line).length <= maxLength) {
      current += '\n' + line;
    } else {
      flush();
      current = line;
    }
  });

  flush();
  return chunks.length ? chunks : [''];
}

function isMostlyChinese(text) {
  const matches = text.match(/[\u4e00-\u9fff]/g) || [];
  return matches.length > 0 && matches.length / Math.max(1, text.length) > 0.25;
}

function decodeEntities(value) {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = value;
  return textarea.value;
}

function cacheGet(key) {
  if (state.translationCache.has(key)) return state.translationCache.get(key);
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + hashString(key));
    if (!raw) return null;
    const value = JSON.parse(raw);
    state.translationCache.set(key, value);
    return value;
  } catch (_) {
    return null;
  }
}

function cacheSet(key, value) {
  state.translationCache.set(key, value);
  try {
    localStorage.setItem(CACHE_PREFIX + hashString(key), JSON.stringify(value));
  } catch (_) { /* 本地存储写满时忽略 */ }
}

function hashString(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/* ---------------- 工具函数 ---------------- */

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function formatNumber(value) {
  const number = Number(value) || 0;
  if (number >= 10000) return (number / 1000).toFixed(0) + 'k';
  if (number >= 1000) return (number / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(number);
}

function timeAgo(iso) {
  if (!iso) return '时间未知';
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(seconds) || seconds < 0) return '刚刚';
  const units = [
    ['年', 31536000], ['个月', 2592000], ['天', 86400], ['小时', 3600], ['分钟', 60]
  ];
  for (const [label, length] of units) {
    if (seconds >= length) return Math.floor(seconds / length) + label + '前';
  }
  return '刚刚';
}

function formatTimestamp(iso) {
  if (!iso) return '未知';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '未知';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function compareTime(a, b) {
  return String(b || '').localeCompare(String(a || ''));
}

function decodeBase64Utf8(base64) {
  const binary = atob(String(base64).replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function toast(message, type = 'info') {
  const element = document.createElement('div');
  element.className = 'toast' + (type ? ' ' + type : '');
  element.textContent = message;
  els.toastContainer.appendChild(element);
  setTimeout(() => {
    element.style.opacity = '0';
    setTimeout(() => element.remove(), 250);
  }, 3200);
}
