(() => {
  const $ = (id) => document.getElementById(id);

  const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname);

  const API_BASE = (() => {
    try {
      const fromQuery = new URLSearchParams(location.search).get('api');
      if (fromQuery) {
        localStorage.setItem('gatita-news-api-base', fromQuery);
        return fromQuery.replace(/\/+$/, '');
      }
      if (window.GATITA_NEWS_API_BASE) {
        return String(window.GATITA_NEWS_API_BASE).replace(/\/+$/, '');
      }
      const saved = localStorage.getItem('gatita-news-api-base');
      if (saved) return saved.replace(/\/+$/, '');
    } catch {}
    if (isLocalHost) return `${location.origin}/news/api`;
    return 'https://api.gatita.tech/news/api';
  })();

  const state = {
    theme: 'light',
    user: null,
    accountChecked: false,
    config: {
      reactionTypes: [
        { id: 'important', label: 'Important' },
        { id: 'insightful', label: 'Insightful' },
        { id: 'well_sourced', label: 'Well-sourced' },
        { id: 'surprising', label: 'Surprising' },
        { id: 'concerning', label: 'Concerning' }
      ],
      retentionDays: 365
    },
    tag: '',
    q: '',
    sort: 'edition',
    articles: [],
    breaking: [],
    total: 0,
    hasMore: false,
    offset: 0,
    currentSlug: '',
    currentArticle: null,
    comments: [],
    replyTo: null,
    editingCommentId: null,
    confirmDeleteId: null,
    feedGeneration: 0,
    articleGeneration: 0
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeUrl(value) {
    try {
      const url = new URL(String(value || '').trim());
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
      return null;
    } catch {
      return null;
    }
  }

  function formatDateHeading(date = new Date()) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  }

  function formatTimestamp(iso) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(ms));
  }

  function formatRelative(iso) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
    if (diffMin < 1) return 'Just published';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ago`;
    const days = Math.floor(diffMin / 1440);
    if (days < 14) return `${days}d ago`;
    return formatTimestamp(iso);
  }

  function buildSignInUrl() {
    const login = new URL('https://gatita.tech/');
    login.searchParams.set('login', '1');
    const redirectTarget = isLocalHost
      ? 'https://news.gatita.tech/'
      : location.href;
    login.searchParams.set('redirect', redirectTarget);
    return login.href;
  }

  async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    try {
      const localToken = isLocalHost ? localStorage.getItem('gatita_news_dev_token') : '';
      if (localToken && !headers.Authorization) {
        headers.Authorization = `Bearer ${localToken}`;
      }
    } catch {}
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Gatita News API returned an unexpected response.');
    }
    const data = await response.json();
    if (!response.ok) {
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      err.code = data.code || '';
      throw err;
    }
    return data;
  }

  // Theme management

  function applyTheme(nextTheme, persist = true) {
    const resolved = nextTheme === 'dark' ? 'dark' : 'light';
    state.theme = resolved;
    document.documentElement.setAttribute('data-theme', resolved);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.content = resolved === 'dark' ? '#000000' : '#F7F4EE';
    const btn = $('themeToggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(resolved === 'dark'));
      btn.textContent = resolved === 'dark' ? 'Light theme' : 'Dark theme';
      btn.setAttribute('aria-label', resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    if (persist) {
      try { localStorage.setItem('gatita-news-theme', resolved); } catch {}
    }
  }

  function initTheme() {
    let saved = '';
    try { saved = localStorage.getItem('gatita-news-theme') || ''; } catch {}
    applyTheme(saved === 'dark' ? 'dark' : 'light', false);
  }

  // Gatita account sync and automatic sign-in

  function renderAvatar(node, displayName, avatarHash) {
    node.replaceChildren();
    const initial = String(displayName || 'G').trim().charAt(0).toUpperCase() || 'G';
    node.textContent = initial;
    if (avatarHash) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = `https://www.gravatar.com/avatar/${encodeURIComponent(avatarHash)}?d=404&s=80`;
      img.addEventListener('error', () => img.remove());
      node.append(img);
    }
  }

  function updateAccountUi() {
    const user = state.user;
    const signInUrl = buildSignInUrl();

    renderAvatar($('accountAvatar'), user ? user.displayName : 'G', user?.avatarHash || '');
    renderAvatar($('accountMenuAvatar'), user ? user.displayName : 'G', user?.avatarHash || '');

    if (user) {
      $('accountLabel').textContent = user.displayName;
      $('accountMenuName').textContent = user.displayName;
      $('accountMenuDetail').textContent = user.email || 'Signed in with Gatita';
      $('accountPrimaryLink').textContent = 'Manage Gatita account';
      $('accountPrimaryLink').href = 'https://gatita.tech/';
      $('runAuditNowBtn').hidden = !user.isAdmin;
    } else {
      $('accountLabel').textContent = state.accountChecked ? 'Sign in' : 'Checking account';
      $('accountMenuName').textContent = 'Guest reader';
      $('accountMenuDetail').textContent = 'Connect your gatita.tech account to react and join discussions.';
      $('accountPrimaryLink').textContent = 'Sign in with Gatita';
      $('accountPrimaryLink').href = signInUrl;
      $('runAuditNowBtn').hidden = true;
    }

    $('commentSignInLink').href = signInUrl;
    if (state.currentArticle) {
      renderCommentComposerState();
      renderReactions(state.currentArticle);
    }
  }

  function syncViaSessionBridge() {
    return new Promise((resolve) => {
      if (isLocalHost) {
        resolve(null);
        return;
      }
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.title = 'Gatita session bridge';
      frame.sandbox = 'allow-scripts allow-same-origin';
      const finish = (user) => {
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        frame.remove();
        resolve(user || null);
      };
      const onMessage = (event) => {
        if (event.origin !== 'https://gatita.tech' || event.source !== frame.contentWindow || event.data?.type !== 'gatita-account') {
          return;
        }
        finish(event.data.user || null);
      };
      const timer = setTimeout(() => finish(null), 7000);
      window.addEventListener('message', onMessage);
      frame.src = 'https://gatita.tech/session-bridge.html';
      document.body.append(frame);
    });
  }

  let accountInFlight = null;
  async function checkAccount(tryBridge = true) {
    if (accountInFlight) return accountInFlight;
    accountInFlight = (async () => {
      try {
        const data = await apiFetch('/me');
        if (data.user) {
          state.user = data.user;
          state.accountChecked = true;
          updateAccountUi();
          return state.user;
        }
        if (tryBridge && !isLocalHost) {
          const bridged = await syncViaSessionBridge();
          if (bridged) {
            const refreshed = await apiFetch('/me').catch(() => ({ user: bridged }));
            state.user = refreshed.user || bridged;
            state.accountChecked = true;
            updateAccountUi();
            return state.user;
          }
        }
        state.user = null;
      } catch {
        state.user = null;
      } finally {
        state.accountChecked = true;
        updateAccountUi();
        accountInFlight = null;
      }
      return state.user;
    })();
    return accountInFlight;
  }

  function toggleAccountMenu(open) {
    $('accountMenu').hidden = !open;
    $('accountButton').setAttribute('aria-expanded', String(open));
    if (!open && $('accountMenu').contains(document.activeElement)) {
      $('accountButton').focus();
    }
  }

  // Editorial tags and routing

  function makeTagRow(tags, interactive = false) {
    const wrap = el('div', 'tag-row');
    for (const tag of (tags || []).slice(0, 4)) {
      const upper = String(tag).toUpperCase();
      const cls = ['BREAKING', 'URGENT'].includes(upper)
        ? 'tag-pill is-breaking'
        : ['DEVELOPING', 'MAJOR'].includes(upper)
          ? 'tag-pill is-priority'
          : 'tag-pill';
      if (interactive) {
        const btn = el('button', cls, tag);
        btn.type = 'button';
        btn.addEventListener('click', () => navigateFront({ tag, q: '' }));
        wrap.append(btn);
      } else {
        wrap.append(el('span', cls, tag));
      }
    }
    return wrap;
  }

  function articleHref(slug) {
    return `?article=${encodeURIComponent(slug)}`;
  }

  function readRouteFromLocation() {
    const params = new URLSearchParams(location.search);
    const article = params.get('article') || '';
    const tag = params.get('tag') || '';
    const q = params.get('q') || '';
    const sort = params.get('sort') === 'latest' ? 'latest' : 'edition';
    return { article, tag, q, sort };
  }

  function pushRoute(paramsObj) {
    const url = new URL(location.href);
    url.search = '';
    for (const [k, v] of Object.entries(paramsObj)) {
      if (v) url.searchParams.set(k, v);
    }
    history.pushState(null, '', url.pathname + url.search);
  }

  function navigateFront({ tag = '', q = '', sort = state.sort } = {}, push = true) {
    state.currentSlug = '';
    state.currentArticle = null;
    state.tag = tag;
    state.q = q;
    state.sort = sort;
    $('newsSearchInput').value = q;
    if (push) {
      pushRoute({
        tag: tag || '',
        q: q || '',
        sort: sort !== 'edition' ? sort : ''
      });
    }
    $('articleView').hidden = true;
    $('frontView').hidden = false;
    document.title = tag ? `${tag} | Gatita News` : q ? `Search: ${q} | Gatita News` : 'Gatita News';
    updateSectionActiveState();
    updateSortButtons();
    loadFeed(true);
    closeMobileSections();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function navigateArticle(slug, push = true) {
    if (!slug) return;
    state.currentSlug = slug;
    if (push) pushRoute({ article: slug });
    $('frontView').hidden = true;
    $('articleView').hidden = false;
    closeMobileSections();
    loadArticle(slug);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateSectionActiveState() {
    document.querySelectorAll('.section-tab').forEach((btn) => {
      const active = (btn.dataset.tag || '').toLowerCase() === (state.tag || '').toLowerCase() && !state.currentSlug;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function updateSortButtons() {
    document.querySelectorAll('.sort-btn').forEach((btn) => {
      const active = btn.dataset.sort === state.sort;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function closeMobileSections() {
    $('sectionNavWrap').classList.remove('is-open');
    $('mobileSectionsBtn').setAttribute('aria-expanded', 'false');
  }

  // Render front page zones

  function renderBreakingBanner(breakingList) {
    const banner = $('breakingBanner');
    const links = $('breakingLinks');
    links.replaceChildren();
    if (!breakingList || !breakingList.length) {
      banner.hidden = true;
      return;
    }
    for (const story of breakingList.slice(0, 3)) {
      const a = el('a', 'breaking-link', story.title);
      a.href = articleHref(story.slug);
      a.addEventListener('click', (event) => {
        event.preventDefault();
        navigateArticle(story.slug);
      });
      links.append(a);
    }
    banner.hidden = false;
  }

  const RIVAL_NEWS_CREDIT_RE = /\b(?:bbc|guardian|npr|al\s*jazeera|le\s*monde|reuters|associated\s*press|ap\s*news|getty|shutterstock|alamy|afp|cnn|new\s*york\s*times|washington\s*post|bloomberg|financial\s*times)\b/i;

  function cleanPhotoCredit(credit) {
    const text = String(credit || '').trim();
    if (!text || RIVAL_NEWS_CREDIT_RE.test(text)) return '';
    return text;
  }

  function renderMetaLine(article) {
    const line = el('div', 'story-meta-line');
    line.append(
      el('span', 'story-source-mark', article.source || 'Gatita News'),
      el('span', 'mono-meta', formatRelative(article.publishedAt)),
      el('span', 'mono-meta', `${article.readTimeMinutes || 1} min read`),
      el('span', 'mono-meta', 'QA verified')
    );
    if (article.commentCount > 0) {
      line.append(el('span', 'mono-meta', `${article.commentCount} comment${article.commentCount === 1 ? '' : 's'}`));
    }
    return line;
  }

  function wireArticleLink(anchor, slug) {
    anchor.href = articleHref(slug);
    anchor.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      navigateArticle(slug);
    });
  }

  function renderFrontPage() {
    const items = state.articles;
    const isFiltered = Boolean(state.tag || state.q);

    $('activeFilterBar').hidden = !isFiltered;
    if (isFiltered) {
      const parts = [];
      if (state.tag) parts.push(`Section: ${state.tag}`);
      if (state.q) parts.push(`Search: "${state.q}"`);
      $('activeFilterText').textContent = `${parts.join(' / ')} (${state.total} result${state.total === 1 ? '' : 's'})`;
    }

    if (!items.length) {
      $('editionContent').hidden = true;
      $('feedEmpty').hidden = false;
      if (isFiltered) {
        $('feedEmptyTitle').textContent = 'No articles match this filter.';
        $('feedEmptyDetail').textContent = 'Try clearing the section tag or broadening your search term.';
        $('feedEmptyAction').textContent = 'Clear filters';
        $('feedEmptyAction').onclick = () => navigateFront({ tag: '', q: '' });
      } else {
        $('feedEmptyTitle').textContent = 'No published editions yet.';
        $('feedEmptyDetail').textContent = 'Gatita Aura audits recent Gatita Search headlines every 15 minutes and publishes only stories that pass source verification and editorial QA.';
        $('feedEmptyAction').textContent = 'Refresh edition';
        $('feedEmptyAction').onclick = () => loadFeed(true);
      }
      return;
    }

    $('feedEmpty').hidden = true;
    $('editionContent').hidden = false;

    // Zone A: Lead story + Dispatch rail
    const lead = items[0];
    const leadWrap = $('leadStory');
    leadWrap.replaceChildren();

    const heroUrl = safeUrl(lead.heroImage?.url);
    leadWrap.classList.toggle('is-typographic', !heroUrl);
    if (heroUrl) {
      const fig = el('figure', 'lead-media');
      const img = document.createElement('img');
      img.src = heroUrl;
      img.alt = lead.heroImage.alt || lead.title;
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        fig.remove();
        leadWrap.classList.add('is-typographic');
      });
      fig.append(img);
      const captionText = lead.heroImage.alt && lead.heroImage.alt !== lead.title ? lead.heroImage.alt : '';
      const creditText = cleanPhotoCredit(lead.heroImage.credit);
      if (captionText || creditText) {
        const cap = document.createElement('figcaption');
        if (captionText) cap.append(el('span', '', captionText));
        if (creditText) cap.append(el('span', 'photo-credit', creditText));
        fig.append(cap);
      }
      leadWrap.append(fig);
    }

    leadWrap.append(makeTagRow(lead.tags, true));
    const leadH1 = el('h1', 'lead-headline');
    const leadLink = el('a', '', lead.title);
    wireArticleLink(leadLink, lead.slug);
    leadH1.append(leadLink);
    leadWrap.append(leadH1);

    if (lead.summary || lead.subtitle) {
      leadWrap.append(el('p', 'lead-summary', lead.summary || lead.subtitle));
    }
    leadWrap.append(renderMetaLine(lead));

    const leadActions = el('div', 'lead-actions');
    const readBtn = el('a', 'btn-primary', 'Read full report');
    wireArticleLink(readBtn, lead.slug);
    leadActions.append(readBtn);
    leadWrap.append(leadActions);

    // Dispatch rail (next 4 stories)
    const dispatchList = $('dispatchList');
    dispatchList.replaceChildren();
    const dispatches = items.slice(1, 5);
    if (!dispatches.length) {
      dispatchList.append(el('p', 'muted-note', 'Additional dispatches will appear here after the next editorial audit.'));
    } else {
      for (const story of dispatches) {
        const card = el('article', 'dispatch-item');
        card.append(makeTagRow(story.tags.slice(0, 2), true));
        const h3 = el('h3', 'dispatch-title');
        const link = el('a', '', story.title);
        wireArticleLink(link, story.slug);
        h3.append(link);
        card.append(h3);
        if (story.summary) card.append(el('p', 'dispatch-summary', story.summary));
        card.append(renderMetaLine(story));
        dispatchList.append(card);
      }
    }

    // Zone B: Secondary 3-column broadsheet band (next 6 stories)
    const secondary = items.slice(5, 11);
    const secondaryGrid = $('secondaryGrid');
    secondaryGrid.replaceChildren();
    $('secondarySection').hidden = !secondary.length;
    for (const story of secondary) {
      const col = el('article', 'secondary-col');
      const thumbUrl = safeUrl(story.heroImage?.url);
      if (thumbUrl) {
        const img = document.createElement('img');
        img.className = 'secondary-thumb';
        img.src = thumbUrl;
        img.alt = story.heroImage.alt || story.title;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => img.remove());
        col.append(img);
      }
      col.append(makeTagRow(story.tags.slice(0, 2), true));
      const h3 = el('h3', 'secondary-title');
      const link = el('a', '', story.title);
      wireArticleLink(link, story.slug);
      h3.append(link);
      col.append(h3);
      if (story.summary) col.append(el('p', 'secondary-summary', story.summary));
      col.append(renderMetaLine(story));
      secondaryGrid.append(col);
    }

    // Zone C: Chronological wire archive (remaining stories)
    const wire = items.slice(11);
    const wireList = $('wireList');
    wireList.replaceChildren();
    $('wireSection').hidden = !wire.length && !state.hasMore;
    $('archiveCount').textContent = `${state.total} article${state.total === 1 ? '' : 's'} in archive`;
    for (const story of wire) {
      const li = el('li', 'wire-row');
      const time = el('time', 'mono-meta', formatTimestamp(story.publishedAt));
      time.dateTime = story.publishedAt;
      const body = el('div', 'wire-body');
      body.append(makeTagRow(story.tags.slice(0, 2), true));
      const h3 = el('h3', 'wire-title');
      const link = el('a', '', story.title);
      wireArticleLink(link, story.slug);
      h3.append(link);
      body.append(h3);
      if (story.summary) body.append(el('p', 'wire-summary', story.summary));
      const counts = el('span', 'mono-meta wire-counts', `${story.totalReactions || 0} reactions / ${story.commentCount || 0} comments`);
      li.append(time, body, counts);
      wireList.append(li);
    }

    $('loadMoreBtn').hidden = !state.hasMore;
  }

  async function loadFeed(reset = false) {
    const gen = ++state.feedGeneration;
    if (reset) {
      state.offset = 0;
      state.articles = [];
      $('feedLoading').hidden = false;
      $('feedError').hidden = true;
      $('feedEmpty').hidden = true;
      $('editionContent').hidden = true;
    } else {
      $('loadMoreBtn').disabled = true;
      $('loadMoreBtn').textContent = 'Loading earlier stories...';
    }

    try {
      const qs = new URLSearchParams({
        sort: state.sort,
        limit: '20',
        offset: String(state.offset)
      });
      if (state.tag) qs.set('tag', state.tag);
      if (state.q) qs.set('q', state.q);
      const data = await apiFetch(`/articles?${qs.toString()}`);
      if (gen !== state.feedGeneration) return;
      state.articles = reset ? (data.articles || []) : [...state.articles, ...(data.articles || [])];
      state.total = Number(data.total || 0);
      state.hasMore = Boolean(data.hasMore);
      state.offset = state.articles.length;
      state.breaking = data.breaking || [];
      $('feedLoading').hidden = true;
      renderBreakingBanner(state.breaking);
      renderFrontPage();
    } catch (error) {
      if (gen !== state.feedGeneration) return;
      $('feedLoading').hidden = true;
      $('feedError').hidden = false;
      $('feedErrorDetail').textContent = error.message || 'The newsroom API did not respond.';
    } finally {
      if (gen === state.feedGeneration) {
        $('loadMoreBtn').disabled = false;
        $('loadMoreBtn').textContent = 'Load earlier stories';
      }
    }
  }

  async function loadTags() {
    try {
      const data = await apiFetch('/tags');
      const list = $('sectionList');
      list.replaceChildren();
      const homeLi = document.createElement('li');
      const homeBtn = el('button', 'section-tab', 'Front Page');
      homeBtn.type = 'button';
      homeBtn.dataset.tag = '';
      homeBtn.addEventListener('click', () => navigateFront({ tag: '', q: state.q }));
      homeLi.append(homeBtn);
      list.append(homeLi);

      for (const entry of (data.tags || []).slice(0, 12)) {
        const li = document.createElement('li');
        const isBreaking = ['BREAKING', 'URGENT'].includes(String(entry.tag).toUpperCase());
        const btn = el('button', isBreaking ? 'section-tab is-breaking-tab' : 'section-tab', entry.tag);
        btn.type = 'button';
        btn.dataset.tag = entry.tag;
        btn.addEventListener('click', () => navigateFront({ tag: entry.tag, q: '' }));
        li.append(btn);
        list.append(li);
      }
      updateSectionActiveState();
    } catch {
      // Front Page tab remains functional even if tags fail.
    }
  }

  // Editorial desk ledger and SSE live updates

  function renderDeskStatus(payload) {
    const desk = payload?.desk || {};
    const stats = payload?.stats || {};
    const dot = $('deskStateDot');
    dot.classList.toggle('is-running', Boolean(desk.running));

    if (desk.running) {
      $('deskStatusText').textContent = desk.message || 'Gatita Aura audit running';
      $('deskFactStage').textContent = desk.message || 'Audit in progress';
    } else if (stats.latestPublishedAt) {
      $('deskStatusText').textContent = `Last edition ${formatRelative(stats.latestPublishedAt)} (15m audit cadence)`;
      $('deskFactStage').textContent = `Standing by (next audit every ${desk.intervalMinutes || 15} min)`;
    } else {
      $('deskStatusText').textContent = 'Editorial desk standing by (15m audit cadence)';
      $('deskFactStage').textContent = desk.message || 'Waiting for next scheduled audit';
    }

    const count = Number(stats.articleCount || 0);
    $('deskFactArchive').textContent = `${count} verified article${count === 1 ? '' : 's'}`;
    $('deskFactRetention').textContent = `${stats.retentionDays || 365} days`;

    if (stats.lastAudit) {
      $('deskFactLastAudit').textContent = `${formatTimestamp(stats.lastAudit.finishedAt || stats.lastAudit.startedAt)} (${stats.lastAudit.publishedCount} published / ${stats.lastAudit.scannedCount} scanned)`;
    } else {
      $('deskFactLastAudit').textContent = 'No completed audit recorded yet';
    }

    const runs = payload?.recentRuns || [];
    const logWrap = $('auditLogWrap');
    const logList = $('auditLogList');
    logList.replaceChildren();
    if (!runs.length) {
      logWrap.hidden = true;
      return;
    }
    logWrap.hidden = false;
    for (const run of runs.slice(0, 6)) {
      const li = el('li', 'audit-log-item');
      li.append(
        el('span', '', run.notes || `Audit ${run.status}`),
        el('span', 'mono-meta', `${formatTimestamp(run.startedAt)} | ${run.scannedCount} scanned, ${run.publishedCount} published`)
      );
      logList.append(li);
    }
  }

  async function loadDeskStatus() {
    try {
      const data = await apiFetch('/status');
      renderDeskStatus(data);
    } catch {
      $('deskStatusText').textContent = 'Newsroom status temporarily unavailable';
    }
  }

  function connectLiveStream() {
    if (typeof EventSource === 'undefined') return;
    try {
      const source = new EventSource(`${API_BASE}/stream`, { withCredentials: true });
      source.addEventListener('update', (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.message) {
            $('deskStatusText').textContent = data.message;
            $('deskFactStage').textContent = data.message;
          }
          $('deskStateDot').classList.toggle('is-running', data.stage && data.stage !== 'idle');
          if (data.type === 'article_published') {
            $('liveUpdateMessage').textContent = `New Gatita News report published: "${data.article?.title || 'Latest story'}".`;
            $('liveUpdateBanner').hidden = false;
            loadDeskStatus();
            loadTags();
          } else if (data.type === 'audit_complete' || data.type === 'audit_error') {
            loadDeskStatus();
          }
        } catch {}
      });
    } catch {}
  }

  // Article reader view

  function renderReactions(article) {
    const grid = $('reactionButtons');
    grid.replaceChildren();
    const types = state.config.reactionTypes || [];
    const counts = article.reactions || {};
    const mine = new Set(article.viewerReactions || []);

    $('reactionsHint').textContent = state.user
      ? `Signed in as ${state.user.displayName}. Select any reaction to toggle it.`
      : 'Sign in with your Gatita account to add a reaction.';

    for (const item of types) {
      const btn = el('button', mine.has(item.id) ? 'reaction-btn is-active' : 'reaction-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(mine.has(item.id)));
      btn.append(
        el('span', '', item.label),
        el('span', 'reaction-count', String(counts[item.id] || 0))
      );
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        handleReactionClick(article.slug, item.id, btn);
      });
      grid.append(btn);
    }
  }

  async function handleReactionClick(slug, reactionId, button) {
    const feedback = $('reactionStatus');
    feedback.classList.remove('is-error');
    if (!state.user) {
      feedback.textContent = 'Sign in with your Gatita account to react to articles.';
      feedback.classList.add('is-error');
      toggleAccountMenu(true);
      return;
    }
    button.disabled = true;
    try {
      const updated = await apiFetch(`/articles/${encodeURIComponent(slug)}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ reaction: reactionId })
      });
      if (state.currentArticle && state.currentArticle.slug === slug) {
        state.currentArticle.reactions = updated.reactions;
        state.currentArticle.viewerReactions = updated.viewerReactions;
        state.currentArticle.totalReactions = updated.totalReactions;
        renderReactions(state.currentArticle);
      }
      feedback.textContent = updated.active ? 'Reaction added.' : 'Reaction removed.';
    } catch (error) {
      feedback.classList.add('is-error');
      feedback.textContent = error.message || 'Unable to save your reaction.';
    } finally {
      button.disabled = false;
    }
  }

  function renderCommentComposerState() {
    if (state.user) {
      $('commentAuthPrompt').hidden = true;
      $('commentForm').hidden = false;
      $('commentAuthorPreview').textContent = state.user.displayName;
    } else {
      $('commentAuthPrompt').hidden = false;
      $('commentForm').hidden = true;
    }
  }

  function renderComments() {
    const list = $('commentsList');
    list.replaceChildren();
    const all = state.comments || [];
    $('commentsCountBadge').textContent = `(${all.length})`;
    $('commentsEmpty').hidden = all.length > 0;
    if (!all.length) return;

    const roots = all.filter((c) => !c.parentId);
    const byParent = new Map();
    for (const comment of all) {
      if (!comment.parentId) continue;
      const group = byParent.get(comment.parentId) || [];
      group.push(comment);
      byParent.set(comment.parentId, group);
    }

    const appendComment = (comment, isReply) => {
      const card = el('article', isReply ? 'comment-item is-reply' : 'comment-item');
      const head = el('div', 'comment-head');
      const authorWrap = el('div', 'comment-author-wrap');
      const avatar = el('span', 'account-avatar');
      avatar.setAttribute('aria-hidden', 'true');
      renderAvatar(avatar, comment.author?.displayName || 'R', comment.author?.avatarHash || '');
      authorWrap.append(avatar, el('span', 'comment-author', comment.author?.displayName || 'Gatita Reader'));

      const timeText = `${formatTimestamp(comment.createdAt)}${comment.edited ? ' (edited)' : ''}`;
      const time = el('time', 'mono-meta', timeText);
      time.dateTime = comment.createdAt;
      head.append(authorWrap, time);
      card.append(head);

      const isOwner = state.user && String(state.user.id) === String(comment.author?.id);
      const canDelete = isOwner || Boolean(state.user?.isAdmin);

      if (state.editingCommentId === comment.id) {
        const editWrap = el('div', 'comment-edit-wrap');
        const textarea = document.createElement('textarea');
        textarea.className = 'comment-edit-input';
        textarea.maxLength = 2000;
        textarea.value = comment.body;
        const editActions = el('div', 'comment-edit-actions');
        const saveBtn = el('button', 'btn-primary compact', 'Save edit');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', () => handleEditComment(comment.id, textarea.value, saveBtn));
        const cancelBtn = el('button', 'btn-secondary compact', 'Cancel');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => {
          state.editingCommentId = null;
          renderComments();
        });
        editActions.append(saveBtn, cancelBtn);
        editWrap.append(textarea, editActions);
        card.append(editWrap);
      } else {
        card.append(el('p', 'comment-body', comment.body));
      }

      const actions = el('div', 'comment-actions');
      if (state.user && !isReply) {
        const replyBtn = el('button', 'comment-action-btn', 'Reply');
        replyBtn.type = 'button';
        replyBtn.addEventListener('click', () => {
          state.replyTo = comment;
          $('replyBanner').hidden = false;
          $('replyBannerText').textContent = `Replying to ${comment.author?.displayName || 'reader'}`;
          $('commentInput').focus();
        });
        actions.append(replyBtn);
      }
      if (isOwner && state.editingCommentId !== comment.id) {
        const editBtn = el('button', 'comment-action-btn', 'Edit');
        editBtn.type = 'button';
        editBtn.addEventListener('click', () => {
          state.editingCommentId = comment.id;
          state.confirmDeleteId = null;
          renderComments();
        });
        actions.append(editBtn);
      }
      if (canDelete) {
        if (state.confirmDeleteId === comment.id) {
          const confirmBtn = el('button', 'comment-action-btn is-danger', 'Confirm delete');
          confirmBtn.type = 'button';
          confirmBtn.addEventListener('click', () => handleDeleteComment(comment.id, confirmBtn));
          const keepBtn = el('button', 'comment-action-btn', 'Keep');
          keepBtn.type = 'button';
          keepBtn.addEventListener('click', () => {
            state.confirmDeleteId = null;
            renderComments();
          });
          actions.append(confirmBtn, keepBtn);
        } else {
          const deleteBtn = el('button', 'comment-action-btn is-danger', 'Delete');
          deleteBtn.type = 'button';
          deleteBtn.addEventListener('click', () => {
            state.confirmDeleteId = comment.id;
            renderComments();
          });
          actions.append(deleteBtn);
        }
      }
      if (actions.children.length) card.append(actions);
      list.append(card);
    };

    for (const root of roots) {
      appendComment(root, false);
      for (const reply of byParent.get(root.id) || []) {
        appendComment(reply, true);
      }
    }
  }

  async function handleEditComment(commentId, body, button) {
    const cleaned = String(body || '').trim();
    if (!cleaned) return;
    button.disabled = true;
    try {
      const data = await apiFetch(`/comments/${encodeURIComponent(commentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: cleaned })
      });
      state.comments = state.comments.map((c) => (c.id === commentId ? data.comment : c));
      state.editingCommentId = null;
      renderComments();
    } catch (error) {
      $('commentFormStatus').classList.add('is-error');
      $('commentFormStatus').textContent = error.message || 'Unable to edit comment.';
    } finally {
      button.disabled = false;
    }
  }

  async function handleDeleteComment(commentId, button) {
    button.disabled = true;
    try {
      await apiFetch(`/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      state.comments = state.comments.filter((c) => c.id !== commentId && c.parentId !== commentId);
      state.confirmDeleteId = null;
      renderComments();
    } catch (error) {
      $('commentFormStatus').classList.add('is-error');
      $('commentFormStatus').textContent = error.message || 'Unable to delete comment.';
    } finally {
      button.disabled = false;
    }
  }

  function renderArticle(article, related) {
    state.currentArticle = article;
    document.title = `${article.title} | Gatita News`;

    $('articleTags').replaceChildren(...makeTagRow(article.tags, true).childNodes);
    $('articleTitle').textContent = article.title;
    $('articleSubtitle').textContent = article.subtitle || article.summary || '';
    $('articleSubtitle').hidden = !($('articleSubtitle').textContent);
    $('articleAuthor').textContent = `Edited by ${article.author?.name || 'Gatita Aura'}`;
    $('articleSourceName').textContent = `Source: ${article.source || 'Gatita News'}`;
    $('articlePublished').textContent = formatTimestamp(article.publishedAt);
    $('articlePublished').dateTime = article.publishedAt;
    $('articleReadTime').textContent = `${article.readTimeMinutes || 1} min read`;

    const heroUrl = safeUrl(article.heroImage?.url);
    if (heroUrl) {
      $('articleHeroFigure').hidden = false;
      $('articleHeroImg').src = heroUrl;
      $('articleHeroImg').alt = article.heroImage.alt || article.title;
      const cap = $('articleHeroCaption');
      cap.replaceChildren();
      const captionText = article.heroImage.alt && article.heroImage.alt !== article.title ? article.heroImage.alt : '';
      const creditText = cleanPhotoCredit(article.heroImage.credit);
      if (captionText) cap.append(el('span', '', captionText));
      if (creditText) {
        const creditSpan = el('span', 'photo-credit');
        const sourceHref = safeUrl(article.heroImage.sourceUrl);
        if (sourceHref && /(?:wikimedia\.org|nasa\.gov)/i.test(sourceHref)) {
          const a = el('a', '', creditText);
          a.href = sourceHref;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          creditSpan.append(a);
        } else {
          creditSpan.textContent = creditText;
        }
        cap.append(creditSpan);
      }
      cap.hidden = !captionText && !creditText;
      $('articleHeroImg').onerror = () => { $('articleHeroFigure').hidden = true; };
    } else {
      $('articleHeroFigure').hidden = true;
    }

    window.GatitaNewsMarkdown.render($('articleMarkdown'), article.contentMarkdown);

    // Reference audit trail (collapsed under Gatita News Verification)
    const sourcesList = $('articleSourcesList');
    sourcesList.replaceChildren();
    const srcCount = (article.sources || []).length;
    $('articleSourceCount').textContent = `${srcCount} reference report${srcCount === 1 ? '' : 's'} checked`;
    for (const src of article.sources || []) {
      const li = document.createElement('li');
      const href = safeUrl(src.url);
      let hostLabel = '';
      if (href) {
        try { hostLabel = new URL(href).hostname.replace(/^www\./, ''); } catch {}
        const a = el('a', '', src.title || hostLabel || href);
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        li.append(a);
      } else {
        li.append(el('span', '', src.title || 'Reference'));
      }
      const meta = [hostLabel, src.publishedAt ? formatTimestamp(src.publishedAt) : ''].filter(Boolean).join(' / ');
      if (meta) li.append(el('span', 'source-publisher', meta));
      sourcesList.append(li);
    }

    // QA audit sidebar
    $('articleQaSummary').textContent = article.qa?.summary || 'Verified by Gatita Aura before publication.';
    $('articleQaStatus').textContent = article.qa?.status === 'revised' ? 'Passed after revision' : 'Passed';
    $('articleQaTurns').textContent = `${article.qa?.turnsUsed || 1} turn${(article.qa?.turnsUsed || 1) === 1 ? '' : 's'}`;
    $('articleQaChecked').textContent = formatTimestamp(article.qa?.checkedAt || article.publishedAt);

    const checksList = $('articleQaChecks');
    checksList.replaceChildren();
    for (const check of article.qa?.checks || []) {
      checksList.append(el('li', '', `${check.ok ? 'PASS' : 'FLAG'}: ${check.name} (${check.detail})`));
    }
    $('articleQaEditorNotes').textContent = article.qa?.editorNotes || '';
    $('articleQaDetails').open = false;
    $('articleSourcesDetails').open = false;

    renderReactions(article);
    $('reactionStatus').textContent = '';
    renderCommentComposerState();
    renderComments();

    // Related stories
    const relatedGrid = $('relatedGrid');
    relatedGrid.replaceChildren();
    $('relatedSection').hidden = !(related && related.length);
    for (const story of related || []) {
      const card = el('article', 'related-card');
      card.append(makeTagRow(story.tags.slice(0, 2), false));
      const h3 = el('h3', 'related-title');
      const link = el('a', '', story.title);
      wireArticleLink(link, story.slug);
      h3.append(link);
      card.append(h3, el('span', 'mono-meta', formatRelative(story.publishedAt)));
      relatedGrid.append(card);
    }
  }

  async function loadArticle(slug) {
    const gen = ++state.articleGeneration;
    state.replyTo = null;
    state.editingCommentId = null;
    state.confirmDeleteId = null;
    $('replyBanner').hidden = true;
    $('articleLoading').hidden = false;
    $('articleError').hidden = true;
    $('articleBodyWrap').hidden = true;

    try {
      const data = await apiFetch(`/articles/${encodeURIComponent(slug)}`);
      if (gen !== state.articleGeneration) return;
      state.comments = data.comments?.comments || [];
      $('articleLoading').hidden = true;
      $('articleBodyWrap').hidden = false;
      renderArticle(data.article, data.related || []);
    } catch (error) {
      if (gen !== state.articleGeneration) return;
      $('articleLoading').hidden = true;
      $('articleError').hidden = false;
      $('articleErrorDetail').textContent = error.message || 'Unable to load this article.';
    }
  }

  // Event wiring

  function bindEvents() {
    $('themeToggle').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    $('accountButton').addEventListener('click', () => {
      toggleAccountMenu($('accountMenu').hidden);
    });

    $('refreshAccountBtn').addEventListener('click', async () => {
      $('refreshAccountBtn').disabled = true;
      $('refreshAccountBtn').textContent = 'Checking...';
      await checkAccount(true);
      $('refreshAccountBtn').disabled = false;
      $('refreshAccountBtn').textContent = 'Check Gatita session';
    });

    document.addEventListener('click', (event) => {
      if (!$('accountMenu').hidden && !$('accountMenu').contains(event.target) && !$('accountButton').contains(event.target)) {
        toggleAccountMenu(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!$('accountMenu').hidden) toggleAccountMenu(false);
        if ($('sectionNavWrap').classList.contains('is-open')) {
          closeMobileSections();
          $('mobileSectionsBtn').focus();
        }
      }
    });

    $('mobileSectionsBtn').addEventListener('click', () => {
      const open = !$('sectionNavWrap').classList.contains('is-open');
      $('sectionNavWrap').classList.toggle('is-open', open);
      $('mobileSectionsBtn').setAttribute('aria-expanded', String(open));
    });

    $('mastheadHome').addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      navigateFront({ tag: '', q: '', sort: 'edition' });
    });

    $('backToFrontLink').addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      navigateFront({ tag: state.tag, q: state.q, sort: state.sort });
    });

    $('articleErrorBack').addEventListener('click', (event) => {
      event.preventDefault();
      navigateFront({ tag: '', q: '', sort: 'edition' });
    });

    $('newsSearchForm').addEventListener('submit', (event) => {
      event.preventDefault();
      navigateFront({ tag: state.tag, q: $('newsSearchInput').value.trim(), sort: state.sort });
    });

    document.querySelectorAll('.sort-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateFront({ tag: state.tag, q: state.q, sort: btn.dataset.sort });
      });
    });

    $('clearFiltersBtn').addEventListener('click', () => navigateFront({ tag: '', q: '' }));
    $('feedRetryBtn').addEventListener('click', () => loadFeed(true));
    $('articleRetryBtn').addEventListener('click', () => loadArticle(state.currentSlug));
    $('loadMoreBtn').addEventListener('click', () => loadFeed(false));
    $('refreshDeskBtn').addEventListener('click', () => loadDeskStatus());

    $('liveReloadBtn').addEventListener('click', () => {
      $('liveUpdateBanner').hidden = true;
      loadFeed(true);
      loadTags();
    });

    $('runAuditNowBtn').addEventListener('click', async () => {
      const btn = $('runAuditNowBtn');
      btn.disabled = true;
      btn.textContent = 'Running audit...';
      try {
        await apiFetch('/admin/audit', { method: 'POST', body: JSON.stringify({ wait: false }) });
        loadDeskStatus();
      } catch (error) {
        $('deskFactStage').textContent = error.message || 'Unable to start audit.';
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = 'Run audit now';
        }, 2500);
      }
    });

    $('copyArticleLinkBtn').addEventListener('click', async () => {
      const btn = $('copyArticleLinkBtn');
      try {
        await navigator.clipboard.writeText(location.href);
        btn.textContent = 'Link copied';
        setTimeout(() => { btn.textContent = 'Copy article link'; }, 2000);
      } catch {
        btn.textContent = 'Copy failed';
        setTimeout(() => { btn.textContent = 'Copy article link'; }, 2000);
      }
    });

    $('commentInput').addEventListener('input', () => {
      $('commentCharCount').textContent = `${$('commentInput').value.length} / 2000`;
    });

    $('cancelReplyBtn').addEventListener('click', () => {
      state.replyTo = null;
      $('replyBanner').hidden = true;
    });

    $('commentForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const status = $('commentFormStatus');
      status.classList.remove('is-error');
      const body = $('commentInput').value.trim();
      if (!body) {
        status.classList.add('is-error');
        status.textContent = 'Write a comment before posting.';
        return;
      }
      if (!state.currentArticle) return;
      $('commentSubmitBtn').disabled = true;
      status.textContent = 'Posting comment...';
      try {
        const data = await apiFetch(`/articles/${encodeURIComponent(state.currentArticle.slug)}/comments`, {
          method: 'POST',
          body: JSON.stringify({
            body,
            parentId: state.replyTo ? state.replyTo.id : null
          })
        });
        state.comments.push(data.comment);
        state.replyTo = null;
        $('replyBanner').hidden = true;
        $('commentInput').value = '';
        $('commentCharCount').textContent = '0 / 2000';
        status.textContent = 'Comment posted.';
        renderComments();
      } catch (error) {
        status.classList.add('is-error');
        status.textContent = error.message || 'Unable to post your comment.';
      } finally {
        $('commentSubmitBtn').disabled = false;
      }
    });

    window.addEventListener('popstate', () => applyRouteFromLocation());
    window.addEventListener('focus', () => checkAccount(false));
  }

  function applyRouteFromLocation() {
    const route = readRouteFromLocation();
    if (route.article) {
      navigateArticle(route.article, false);
    } else {
      navigateFront({ tag: route.tag, q: route.q, sort: route.sort }, false);
    }
  }

  async function init() {
    initTheme();
    $('editionDate').textContent = formatDateHeading();
    $('editionDate').dateTime = new Date().toISOString().slice(0, 10);
    bindEvents();

    apiFetch('/config')
      .then((cfg) => { state.config = { ...state.config, ...cfg }; })
      .catch(() => {});

    await Promise.allSettled([
      checkAccount(true),
      loadTags(),
      loadDeskStatus()
    ]);

    applyRouteFromLocation();
    connectLiveStream();
  }

  init();
})();
