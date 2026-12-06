'use strict';

/* GitHub 中文雷达 —— 纯前端逻辑
 * 依赖：GitHub REST API、公开翻译接口、marked + DOMPurify（CDN，失败时降级为纯文本）
 */

const GH_API = 'https://api.github.com';
const TOKEN_KEY = 'gzh_token';
const CACHE_PREFIX = 'gzh_translate_';
const MAX_README_CHARS = 12000;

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

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  config: DEFAULT_CONFIG,
  trending: null,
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

  els.tokenInput.value = state.token;

  bindUI();
  await loadConfig();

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

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.detailModal.classList.contains('hidden')) closeDetail();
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
  els.trendingStatus.textContent =
    '更新于 ' + formatTimestamp(data.generated_at) + ' · 每 ' + minutes + ' 分钟自动检查';
}

async function fetchTrendingFromApi() {
  const now = new Date();
  const settings = state.config.trending || {};
  const days = Number(settings.recentDays) || 30;
  const minStars = Number(settings.minStars) || 50;
  const perCategory = Number(settings.perCategory) || 10;
  const recentDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const categories = [];

  for (const category of state.config.categories) {
    const parts = [];
    if (category.topics && category.topics.length) {
      parts.push(category.topics.map((topic) => 'topic:' + topic).join(' '));
    }
    if (category.languages && category.languages.length) {
      parts.push(category.languages.map((language) => 'language:' + language).join(' '));
    }
    parts.push('stars:>=' + minStars);
    parts.push('pushed:>=' + recentDate);

    const query = parts.join(' ');
    const path = '/search/repositories?q=' + encodeURIComponent(query) +
      '&sort=stars&order=desc&per_page=' + perCategory;

    let items = [];
    try {
      const response = await apiFetch(path);
      items = response.items || [];
    } catch (error) {
      console.warn('分类抓取失败：' + category.id, error);
    }

    const repos = items.map((repo) => mapRepo(repo, now));
    categories.push({
      id: category.id,
      name: category.name,
      icon: category.icon || '',
      generated_at: now.toISOString(),
      top: repos.slice(0, perCategory),
      trending: [...repos].sort((a, b) => compareTime(b.pushed_at, a.pushed_at)).slice(0, perCategory)
    });
  }

  return {
    generated_at: now.toISOString(),
    source: 'client-api',
    configVersion: state.config.version,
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
