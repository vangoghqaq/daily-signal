const DB_NAME = "finance-brief";
const DB_VERSION = 1;
const SNAPSHOT_STORE = "snapshots";
const SETTINGS_STORE = "settings";
const SAVED_KEY = "saved-items";
const THEME_KEY = "finance-brief-theme";
const FALLBACK_SNAPSHOT_KEY = "finance-brief-latest";
const LAST_FETCH_KEY = "finance-brief-last-fetch";
const DEFAULT_GROUPS = [
  { id: "macro", label: "Macro", shortLabel: "Macro", description: "Official data & policy" },
  { id: "market", label: "Markets", shortLabel: "Markets", description: "Markets, industries & institutions" },
  { id: "flash", label: "Live Wire", shortLabel: "Wire", description: "Breaking finance headlines" },
  { id: "general", label: "Business", shortLabel: "Business", description: "Business & in-depth reporting" },
  { id: "overseas", label: "Global", shortLabel: "Global", description: "World markets & policy" }
];

const GROUP_LABELS_EN = Object.fromEntries(
  DEFAULT_GROUPS.map((group) => [group.id, group])
);

function englishGroup(group) {
  const en = GROUP_LABELS_EN[group.id];
  return en ? { ...group, label: en.label, shortLabel: en.shortLabel } : group;
}

// Local Mac mode (localhost) talks to the collector API; anywhere else
// (GitHub Pages) the site is static and reads ./data/*.json published by
// GitHub Actions. On localhost we still fall back to the static files if
// the API is unreachable, so `node scripts/serve.mjs` previews work too.
const IS_LOCAL = ["localhost", "127.0.0.1", "::1"].includes(location.hostname);
const STATIC_MODE = !IS_LOCAL;

const state = {
  snapshot: emptySnapshot(),
  archives: [],
  activeGroup: "all",
  activeScope: "all",
  activeSources: new Set(),
  query: "",
  sort: "desc",
  selectedDate: dateKeyShanghai(new Date()),
  saved: new Set(readJsonLocalStorage(SAVED_KEY, [])),
  loading: true,
  offline: !navigator.onLine,
  serverDown: false,
  lastFetchAt: Number(localStorage.getItem(LAST_FETCH_KEY) || 0),
  sourceObjects: new Map(),
  groupObjects: new Map(),
  extraSnapshot: null
};

const elements = {
  body: document.body,
  mastheadWeekday: document.querySelector("#masthead-weekday"),
  mastheadDate: document.querySelector("#masthead-date"),
  statusLight: document.querySelector("#status-light"),
  statusText: document.querySelector("#status-text"),
  statusCount: document.querySelector("#status-count"),
  statusSources: document.querySelector("#status-sources"),
  statusNext: document.querySelector("#status-next"),
  offlineBadge: document.querySelector("#offline-badge"),
  connectionBadgeText: document.querySelector("#connection-badge-text"),
  categoryNav: document.querySelector("#category-nav"),
  sourceFilterList: document.querySelector("#source-filter-list"),
  sourceReset: document.querySelector("#source-reset"),
  savedFilter: document.querySelector("#saved-filter"),
  savedCount: document.querySelector("#saved-count"),
  briefingKicker: document.querySelector("#briefing-kicker"),
  briefingTitle: document.querySelector("#briefing-title"),
  briefingSubtitle: document.querySelector("#briefing-subtitle"),
  previousDate: document.querySelector("#previous-date"),
  nextDate: document.querySelector("#next-date"),
  dateButton: document.querySelector("#date-button"),
  dateButtonLabel: document.querySelector("#date-button-label"),
  metricStrip: document.querySelector("#metric-strip"),
  searchInput: document.querySelector("#search-input"),
  mobileSearchInput: document.querySelector("#mobile-search-input"),
  searchToggle: document.querySelector("#search-toggle"),
  sortButton: document.querySelector("#sort-button"),
  refreshButton: document.querySelector("#refresh-button"),
  themeToggle: document.querySelector("#theme-toggle"),
  mobileFilterButton: document.querySelector("#mobile-filter-button"),
  leadGrid: document.querySelector("#lead-grid"),
  newsList: document.querySelector("#news-list"),
  emptyState: document.querySelector("#empty-state"),
  clearFilters: document.querySelector("#clear-filters"),
  feedHeading: document.querySelector("#feed-heading"),
  resultCount: document.querySelector("#result-count"),
  sourcePulseList: document.querySelector("#source-pulse-list"),
  pulseTime: document.querySelector("#pulse-time"),
  dayMap: document.querySelector("#day-map"),
  archiveList: document.querySelector("#archive-list"),
  archivePicker: document.querySelector("#archive-picker"),
  dateDialog: document.querySelector("#date-dialog"),
  mobileNav: document.querySelector("#mobile-nav"),
  toastRegion: document.querySelector("#toast-region"),
  footerDataVersion: document.querySelector("#footer-data-version")
};

function emptySnapshot() {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    date: dateKeyShanghai(new Date()),
    groupCatalog: DEFAULT_GROUPS,
    sources: [],
    stats: {
      total: 0,
      today: 0,
      healthySources: 0,
      cachedSources: 0,
      errorSources: 0,
      sourceTotal: 0,
      byGroup: {},
      bySource: {}
    },
    items: []
  };
}

function readJsonLocalStorage(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function safeUrl(value = "") {
  try {
    const url = new URL(value, location.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function safeImage(value = "") {
  const url = safeUrl(value);
  if (url.startsWith("http://")) return `https://${url.slice(7)}`;
  return url || "";
}

function icon(name, className = "") {
  return `<svg${className ? ` class="${className}"` : ""} aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function dateKeyShanghai(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatChineseDate(value, options = {}) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "--";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: options.short ? undefined : "numeric",
    month: options.short ? "short" : "short",
    day: options.short ? "2-digit" : "numeric",
    weekday: options.weekday ? "long" : undefined
  }).format(date);
}

function formatWeekday(value) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    weekday: "long"
  }).format(new Date(value));
}

function formatTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "--:--";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function formatRelative(value) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "--";
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)}d ago`;
  return formatChineseDate(value, { short: true });
}

function formatCountdown(value) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Waiting to refresh";
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  if (seconds <= 0) return "Refreshing soon";
  if (seconds < 60) return `Refresh in ${seconds}s`;
  return `Refresh in ${Math.ceil(seconds / 60)}m`;
}

function groupMeta(groupId) {
  return (
    state.groupObjects.get(groupId) ||
    DEFAULT_GROUPS.find((group) => group.id === groupId) || {
      id: groupId,
      label: groupId,
      shortLabel: groupId,
      description: ""
    }
  );
}

function sourceMeta(sourceId) {
  return state.sourceObjects.get(sourceId) || {
    id: sourceId,
    name: sourceId,
    shortName: sourceId,
    state: "idle",
    itemCount: 0,
    proxy: false
  };
}

function groupIcon(groupId) {
  return (
    {
      macro: "landmark",
      market: "chart",
      flash: "radio",
      general: "newspaper",
      overseas: "arrow-up-right"
    }[groupId] || "newspaper"
  );
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SNAPSHOT_STORE)) {
        database.createObjectStore(SNAPSHOT_STORE);
      }
      if (!database.objectStoreNames.contains(SETTINGS_STORE)) {
        database.createObjectStore(SETTINGS_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbPut(store, key, value) {
  const database = await openDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(store, "readwrite");
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

async function idbGet(store, key) {
  const database = await openDatabase();
  const value = await new Promise((resolve, reject) => {
    const transaction = database.transaction(store, "readonly");
    const request = transaction.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return value;
}

async function saveSnapshotLocally(snapshot) {
  try {
    await idbPut(SNAPSHOT_STORE, "latest", snapshot);
    await idbPut(SNAPSHOT_STORE, snapshot.date, snapshot);
  } catch {
    try {
      localStorage.setItem(FALLBACK_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage may be denied in private browsing; the live response still renders.
    }
  }
}

async function readSnapshotLocally() {
  try {
    const stored = await idbGet(SNAPSHOT_STORE, "latest");
    if (stored) return stored;
  } catch {
    // Fall through to localStorage.
  }
  return readJsonLocalStorage(FALLBACK_SNAPSHOT_KEY, null);
}

function updateCatalogs(snapshot) {
  state.groupObjects = new Map(
    (snapshot.groupCatalog?.length ? snapshot.groupCatalog : DEFAULT_GROUPS).map(englishGroup).map((group) => [
      group.id,
      group
    ])
  );
  state.sourceObjects = new Map((snapshot.sources || []).map((source) => [source.id, source]));
}

function mergeExtraSnapshot(snapshot, extra) {
  if (!extra || !Array.isArray(extra.items) || !extra.items.length) return snapshot;

  const sourceMap = new Map((snapshot.sources || []).map((source) => [source.id, source]));
  for (const source of extra.sources || []) sourceMap.set(source.id, source);

  const itemMap = new Map();
  for (const item of [...(snapshot.items || []), ...extra.items]) {
    const key = item.url
      ? item.url.replace(/^https?:/, "").replace(/[?#].*$/, "")
      : `${item.title}|${String(item.publishedAt).slice(0, 10)}`;
    if (!itemMap.has(key)) itemMap.set(key, item);
  }

  const items = [...itemMap.values()].sort(
    (a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0)
  );
  const sources = [...sourceMap.values()];
  const todayKey = dateKeyShanghai(new Date());
  const byGroup = {};
  const bySource = {};
  for (const item of items) {
    byGroup[item.group] = (byGroup[item.group] || 0) + 1;
    bySource[item.sourceId] = (bySource[item.sourceId] || 0) + 1;
  }

  return {
    ...snapshot,
    generatedAt:
      Date.parse(extra.generatedAt || 0) > Date.parse(snapshot.generatedAt || 0)
        ? extra.generatedAt
        : snapshot.generatedAt,
    sources,
    items,
    stats: {
      ...snapshot.stats,
      total: items.length,
      today: items.filter((item) => dateKeyShanghai(item.publishedAt) === todayKey).length,
      healthySources: sources.filter((source) => source.state === "ok").length,
      cachedSources: sources.filter((source) => source.state === "cached").length,
      errorSources: sources.filter((source) => source.state === "error").length,
      sourceTotal: sources.length,
      byGroup,
      bySource
    }
  };
}

function setSnapshot(snapshot, { save = true, loading = false } = {}) {
  state.snapshot = {
    ...emptySnapshot(),
    ...snapshot,
    stats: { ...emptySnapshot().stats, ...(snapshot.stats || {}) },
    items: Array.isArray(snapshot.items) ? snapshot.items : []
  };
  state.selectedDate = state.snapshot.date || state.selectedDate;
  state.loading = loading;
  updateCatalogs(state.snapshot);
  if (save) saveSnapshotLocally(state.snapshot);
  render();
}

async function fetchExtraSources() {
  if (STATIC_MODE) return null;
  try {
    const response = await fetch(`./extra-sources.json?ts=${Date.now()}`, {
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return state.extraSnapshot;
    state.extraSnapshot = await response.json();
    return state.extraSnapshot;
  } catch {
    return state.extraSnapshot;
  }
}

function filteredItems() {
  const query = state.query.trim().toLowerCase();
  const items = state.snapshot.items.filter((item) => {
    if (state.activeGroup !== "all" && item.group !== state.activeGroup) return false;
    if (state.activeSources.size && !state.activeSources.has(item.sourceId)) return false;
    if (state.activeScope === "important" && !item.important) return false;
    if (state.activeScope === "saved" && !state.saved.has(item.id)) return false;
    if (query) {
      const haystack = [
        item.title,
        item.summary,
        item.sourceName,
        ...(Array.isArray(item.tags) ? item.tags : [])
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return items.sort((a, b) => {
    const difference = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    return state.sort === "desc" ? difference : -difference;
  });
}

function render() {
  renderDateHeader();
  renderCategoryNav();
  renderSourceFilters();
  renderMetrics();
  renderLeadStories();
  renderNewsList();
  renderSourcePulse();
  renderDayMap();
  renderMobileNav();
  renderStatus();
}

function renderDateHeader() {
  const date = new Date();
  elements.mastheadWeekday.textContent = formatWeekday(date);
  elements.mastheadDate.textContent = formatChineseDate(date);

  const isToday = state.selectedDate === dateKeyShanghai(new Date());
  elements.dateButtonLabel.textContent = isToday
    ? "Today"
    : formatChineseDate(`${state.selectedDate}T12:00:00+08:00`, { short: true });
  elements.nextDate.disabled = isToday;
  elements.nextDate.style.opacity = isToday ? "0.35" : "1";

  elements.briefingKicker.textContent = isToday ? "TODAY'S BRIEF" : "ARCHIVE BRIEF";
  elements.briefingTitle.textContent = isToday ? "Today's Brief" : "Archive Brief";
  elements.briefingSubtitle.textContent = isToday
    ? "Macro, markets, the live wire & the world"
    : `${formatChineseDate(`${state.selectedDate}T12:00:00+08:00`, { weekday: true })} · Archive snapshot`;
}

function renderCategoryNav() {
  const groups = [
    { id: "all", label: "All Briefs", shortLabel: "All", description: "Every source & section" },
    ...(state.snapshot.groupCatalog?.length ? state.snapshot.groupCatalog : DEFAULT_GROUPS).map(englishGroup)
  ];
  const counts = state.snapshot.stats.byGroup || {};

  elements.categoryNav.innerHTML = groups
    .map((group) => {
      const count = group.id === "all" ? state.snapshot.items.length : counts[group.id] || 0;
      return `
        <button class="category-button ${state.activeGroup === group.id ? "is-active" : ""}"
          type="button" data-group="${escapeHtml(group.id)}"
          style="--category-color: ${
            group.id === "all"
              ? "var(--accent)"
              : group.id === "macro"
                ? "var(--pine)"
                : group.id === "market"
                  ? "var(--blue)"
                  : group.id === "flash"
                    ? "var(--accent)"
                    : group.id === "general"
                      ? "var(--amber)"
                      : "#7b5ea7"
          }">
          <span class="category-icon">${icon(groupIcon(group.id))}</span>
          <span class="category-label">${escapeHtml(group.label)}</span>
          <span class="category-count">${count}</span>
        </button>
      `;
    })
    .join("");
}

function renderSourceFilters() {
  elements.savedCount.textContent = `${state.saved.size} saved`;
  elements.savedFilter.classList.toggle("is-active", state.activeScope === "saved");

  const groups = (state.snapshot.groupCatalog?.length ? state.snapshot.groupCatalog : DEFAULT_GROUPS).map(englishGroup);
  elements.sourceFilterList.innerHTML = groups
    .map((group) => {
      const sources = state.snapshot.sources.filter((source) => source.group === group.id);
      if (!sources.length) return "";
      return `
        <div class="source-filter-group">
          <div class="source-filter-group-label">${escapeHtml(group.label)}</div>
          ${sources
            .map((source) => {
              const active = !state.activeSources.size || state.activeSources.has(source.id);
              return `
                <button class="source-filter-button ${active ? "is-active" : ""}"
                  type="button" data-source="${escapeHtml(source.id)}">
                  <span class="source-check">${icon("check")}</span>
                  <span class="source-filter-name">${escapeHtml(source.name)}</span>
                  <span class="source-filter-dot is-${escapeHtml(source.state)}" title="${escapeHtml(
                    source.state
                  )}"></span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;
    })
    .join("");
}

function renderMetrics() {
  const stats = state.snapshot.stats;
  const importantCount = state.snapshot.items.filter((item) => item.important).length;
  const liveSources = (stats.healthySources || 0) + (stats.cachedSources || 0);
  elements.metricStrip.innerHTML = `
    <div class="metric-item">
      <span class="metric-label">${icon("newspaper")}Today</span>
      <strong class="metric-value">${stats.today || 0}</strong>
      <small class="metric-detail">${stats.total || 0} stories in snapshot</small>
    </div>
    <div class="metric-item">
      <span class="metric-label">${icon("radio")}Sources</span>
      <strong class="metric-value">${liveSources}/${stats.sourceTotal || 0}</strong>
      <small class="metric-detail">${stats.cachedSources || 0} on cache</small>
    </div>
    <div class="metric-item">
      <span class="metric-label">${icon("chart")}Top Stories</span>
      <strong class="metric-value">${importantCount}</strong>
      <small class="metric-detail">Ranked by topic & event weight</small>
    </div>
    <div class="metric-item">
      <span class="metric-label">${icon("clock")}Updated</span>
      <strong class="metric-value">${formatRelative(state.snapshot.generatedAt)}</strong>
      <small class="metric-detail">Snapshot ${formatTime(state.snapshot.generatedAt)}</small>
    </div>
  `;
}

function leadStoryMarkup(item, minor = false) {
  const image = safeImage(item.image);
  const url = safeUrl(item.url);
  const tag = item.tags?.[0] || groupMeta(item.group).shortLabel;
  return `
    <article class="lead-story ${minor ? "minor" : ""}">
      ${image ? `<img class="lead-story-image" src="${escapeHtml(image)}" alt="" loading="lazy" />` : ""}
      <div class="lead-story-content">
        <div class="lead-meta">
          <span class="source-badge">${escapeHtml(item.sourceName)}</span>
          <span>${formatTime(item.publishedAt)}</span>
          <span>${escapeHtml(tag)}</span>
        </div>
        <h2>
          <a class="news-link" href="${escapeHtml(url || "#")}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(item.title)}
          </a>
        </h2>
        ${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}
      </div>
    </article>
  `;
}

function renderLeadStories() {
  const items = filteredItems();
  const important = items.filter((item) => item.important);
  const leads = (important.length >= 2 ? important : items).slice(0, 3);
  elements.leadGrid.innerHTML = leads.map((item, index) => leadStoryMarkup(item, index > 0)).join("");
}

function newsItemMarkup(item, index) {
  const image = safeImage(item.image);
  const url = safeUrl(item.url);
  const source = sourceMeta(item.sourceId);
  const tags = Array.isArray(item.tags) ? item.tags.slice(0, 3) : [];
  const saved = state.saved.has(item.id);
  return `
    <article class="news-item ${item.important ? "is-important" : ""} ${
      image ? "has-image" : ""
    }" data-item-id="${escapeHtml(item.id)}" style="animation-delay:${Math.min(index * 18, 180)}ms">
      <div class="news-copy">
        <div class="news-topline">
          <span class="source-name ${source.proxy ? "is-proxy" : ""}">${escapeHtml(
            item.sourceName
          )}</span>
          <span class="news-time">${formatTime(item.publishedAt)}</span>
          ${item.important ? `<span class="important-label">${icon("check")}TOP</span>` : ""}
        </div>
        <h3>
          <a class="news-link" href="${escapeHtml(url || "#")}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(item.title)}
          </a>
        </h3>
        ${item.summary ? `<p class="news-summary">${escapeHtml(item.summary)}</p>` : ""}
        ${
          tags.length
            ? `<div class="news-tags">${tags
                .map(
                  (tag, tagIndex) =>
                    `<span class="tag ${tagIndex === 0 ? "is-primary" : ""}">${escapeHtml(tag)}</span>`
                )
                .join("")}</div>`
            : ""
        }
      </div>
      <div class="news-aside">
        ${
          image
            ? `<a class="news-image" href="${escapeHtml(url || "#")}" target="_blank" rel="noopener noreferrer">
                <img src="${escapeHtml(image)}" alt="" loading="lazy" />
              </a>`
            : ""
        }
        <div class="news-actions">
          <button class="bookmark-button ${saved ? "is-saved" : ""}" type="button" data-action="save"
            aria-label="${saved ? "Remove from saved" : "Save"}" title="${saved ? "Remove from saved" : "Save"}">
            ${icon("bookmark")}
          </button>
          <button class="share-button" type="button" data-action="share" aria-label="Share" title="Share">
            ${icon("share")}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderNewsList() {
  const items = filteredItems();
  elements.resultCount.textContent = `${items.length} stories`;
  elements.feedHeading.textContent =
    state.activeScope === "important"
      ? "Top Stories"
      : state.activeScope === "saved"
        ? "Saved Stories"
        : "The Wire";
  elements.emptyState.hidden = items.length > 0 || state.loading;

  if (state.loading && !state.snapshot.items.length) {
    elements.newsList.innerHTML = Array.from(
      { length: 6 },
      () => `
        <div class="loading-row">
          <span class="loading-line"></span>
          <span class="loading-line"></span>
          <span class="loading-line"></span>
        </div>
      `
    ).join("");
    return;
  }

  elements.newsList.innerHTML = items.map(newsItemMarkup).join("");
}

function renderSourcePulse() {
  const sources = state.snapshot.sources || [];
  elements.pulseTime.textContent = formatTime(state.snapshot.generatedAt);
  elements.sourcePulseList.innerHTML = sources
    .map((source) => {
      const stateText =
        source.state === "ok"
          ? "Live"
          : source.state === "cached"
            ? "Cached"
            : source.state === "error"
              ? "Error"
              : "Waiting";
      return `
        <div class="source-pulse-item" title="${escapeHtml(source.error || source.endpoint || "")}">
          <span class="pulse-dot ${escapeHtml(source.state)}"></span>
          <span class="source-pulse-copy">
            <strong>${escapeHtml(source.name)}</strong>
            <small>${stateText} · ${
              source.lastSuccessAt ? formatRelative(source.lastSuccessAt) : "never yet"
            }</small>
          </span>
          <span class="source-pulse-count">${source.itemCount || 0}</span>
        </div>
      `;
    })
    .join("");
}

function renderDayMap() {
  const hourCounts = Array(12).fill(0);
  for (const item of state.snapshot.items) {
    const hour = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Shanghai",
        hour: "2-digit",
        hour12: false
      }).format(new Date(item.publishedAt))
    );
    if (Number.isFinite(hour)) hourCounts[Math.floor(hour / 2)] += 1;
  }
  const max = Math.max(1, ...hourCounts);
  elements.dayMap.innerHTML = hourCounts
    .map((count, index) => {
      const height = Math.max(5, Math.round((count / max) * 82));
      return `<span class="day-map-bar" data-hour="${String(index * 2).padStart(2, "0")}"
        style="height:${height}%" title="${index * 2}:00–${index * 2 + 1}:59 · ${count} stories"></span>`;
    })
    .join("");
}

function renderStatus() {
  const stats = state.snapshot.stats;
  const hasItems = state.snapshot.items.length > 0;
  const onlineSources = (stats.healthySources || 0) + (stats.cachedSources || 0);
  const nextStatuses = (state.snapshot.sources || [])
    .map((source) => Date.parse(source.nextRefreshAt))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

  elements.statusCount.textContent = stats.total || 0;
  elements.statusSources.textContent = `${onlineSources}/${stats.sourceTotal || 0}`;
  elements.statusNext.textContent = STATIC_MODE
    ? "Auto-update · 30 min"
    : nextStatuses.length
      ? formatCountdown(new Date(nextStatuses[0]))
      : "Waiting to collect";
  elements.offlineBadge.hidden = STATIC_MODE
    ? !state.offline
    : !(state.offline || state.serverDown);
  elements.connectionBadgeText.textContent = state.offline ? "Offline" : "Service offline";

  elements.statusLight.classList.remove("is-online", "is-offline");
  if (state.serverDown && !state.offline) {
    elements.statusLight.classList.add("is-offline");
    elements.statusText.textContent = "Local collector is not running — showing cache";
  } else if (state.offline) {
    elements.statusLight.classList.add("is-offline");
    elements.statusText.textContent = hasItems
      ? `Offline snapshot · updated ${formatRelative(state.snapshot.generatedAt)}`
      : "Offline, no local snapshot yet";
  } else if (state.loading && !hasItems) {
    elements.statusText.textContent = "Building the first snapshot…";
  } else if (STATIC_MODE && hasItems) {
    elements.statusLight.classList.add("is-online");
    elements.statusText.textContent =
      `Updated · ${formatRelative(state.snapshot.generatedAt)} · auto-refresh every 30 min`;
  } else if (state.snapshot.refreshing) {
    elements.statusLight.classList.add("is-online");
    elements.statusText.textContent = `Updating in background · ${stats.total || 0} stories shown`;
  } else if (stats.errorSources > 0) {
    elements.statusLight.classList.add("is-online");
    elements.statusText.textContent = `${onlineSources} sources live, ${stats.errorSources} unreachable`;
  } else {
    elements.statusLight.classList.add("is-online");
    elements.statusText.textContent = `Updated · ${formatRelative(state.snapshot.generatedAt)}`;
  }
}

function renderMobileNav() {
  const groups = [
    { id: "all", shortLabel: "All", icon: "newspaper" },
    ...DEFAULT_GROUPS.map((group) => ({
      id: group.id,
      shortLabel: group.shortLabel,
      icon: groupIcon(group.id)
    }))
  ];
  elements.mobileNav.innerHTML = groups
    .map(
      (group) => `
        <button class="${state.activeGroup === group.id ? "is-active" : ""}"
          type="button" data-mobile-group="${escapeHtml(group.id)}">
          ${icon(group.icon)}
          <span>${escapeHtml(group.shortLabel)}</span>
        </button>
      `
    )
    .join("");
}

function renderArchives() {
  const dates = state.archives.length ? state.archives : [dateKeyShanghai(new Date())];
  const markup = dates
    .slice(0, 8)
    .map((date) => {
      const isToday = date === dateKeyShanghai(new Date());
      return `
        <button class="archive-button" type="button" data-date="${escapeHtml(date)}">
          <strong>${isToday ? "Today" : formatChineseDate(`${date}T12:00:00+08:00`)}</strong>
          <small>${date}</small>
        </button>
      `;
    })
    .join("");
  elements.archiveList.innerHTML = markup || '<div class="archive-empty">No archive yet</div>';
  elements.archivePicker.innerHTML = markup || '<div class="archive-empty">No archive yet</div>';
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  elements.toastRegion.append(toast);
  setTimeout(() => toast.remove(), 2800);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  const preferred =
    stored ||
    (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(preferred);
}

function setScope(scope) {
  state.activeScope = scope;
  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.scope === scope);
  });
  render();
}

function setGroup(group) {
  state.activeGroup = group;
  elements.body.classList.remove("filters-open");
  render();
}

function setQuery(value) {
  state.query = value;
  if (elements.searchInput.value !== value) elements.searchInput.value = value;
  if (elements.mobileSearchInput.value !== value) elements.mobileSearchInput.value = value;
  render();
}

function clearFilters() {
  state.activeGroup = "all";
  state.activeScope = "all";
  state.activeSources.clear();
  state.query = "";
  elements.searchInput.value = "";
  elements.mobileSearchInput.value = "";
  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.scope === "all");
  });
  render();
}

function toggleSaved(itemId) {
  if (state.saved.has(itemId)) state.saved.delete(itemId);
  else state.saved.add(itemId);
  localStorage.setItem(SAVED_KEY, JSON.stringify([...state.saved]));
  render();
  showToast(state.saved.has(itemId) ? "Saved" : "Removed from saved");
}

async function shareItem(item) {
  const shareData = {
    title: item.title,
    text: `${item.sourceName}：${item.title}`,
    url: item.url
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
    await navigator.clipboard.writeText(`${shareData.text}\n${shareData.url}`);
    showToast("Link copied");
  } catch (error) {
    if (error?.name !== "AbortError") showToast("Sharing failed — open the original instead");
  }
}

async function loadArchives() {
  const endpoints = STATIC_MODE
    ? ["./data/archives.json"]
    : ["/api/archives", "./data/archives.json"];
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) continue;
      const payload = await response.json();
      state.archives = Array.isArray(payload.dates) ? payload.dates : [];
      renderArchives();
      return;
    } catch {
      // Try the next endpoint.
    }
  }
  renderArchives();
}

async function fetchFeed(date = "") {
  const staticEndpoint = date
    ? `./data/archive/${encodeURIComponent(date)}.json`
    : `./data/latest.json?ts=${Date.now()}`;
  const endpoints = STATIC_MODE
    ? [staticEndpoint]
    : [date ? `/api/feed?date=${encodeURIComponent(date)}` : "/api/feed?refresh=1", staticEndpoint];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    let snapshot = null;
    let lastError = null;
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" }
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || `HTTP ${response.status}`);
        }
        snapshot = await response.json();
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!snapshot) throw lastError || new Error("No data available");
    const extra = date ? null : await fetchExtraSources();
    const mergedSnapshot = extra ? mergeExtraSnapshot(snapshot, extra) : snapshot;
    const waitingForFirstSnapshot = Boolean(snapshot.refreshing && !snapshot.items.length);
    setSnapshot(mergedSnapshot, { loading: waitingForFirstSnapshot });
    state.offline = false;
    state.serverDown = false;
    state.lastFetchAt = Date.now();
    localStorage.setItem(LAST_FETCH_KEY, String(state.lastFetchAt));
    renderStatus();
    return snapshot;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadLatest({ silent = false } = {}) {
  if (!silent) {
    state.loading = !state.snapshot.items.length;
    renderNewsList();
  }
  try {
    await fetchFeed();
    if (!silent && state.snapshot.items.length) showToast("News updated");
  } catch (error) {
    state.offline = !navigator.onLine;
    state.serverDown = navigator.onLine;
    if (!navigator.onLine) {
      renderStatus();
      return;
    }
    if (!state.snapshot.items.length) {
      state.loading = false;
      render();
    }
    if (!silent) showToast(error.message || "Update failed for now");
  }
}

async function manualRefresh() {
  if (elements.refreshButton.classList.contains("is-loading")) return;
  elements.refreshButton.classList.add("is-loading");
  elements.body.classList.add("is-refreshing");
  const before = new Set(state.snapshot.items.map((item) => item.id));
  try {
    let snapshot;
    if (STATIC_MODE) {
      // No collector to poke: re-fetch the latest published snapshot.
      snapshot = await fetchFeed();
    } else {
      const response = await fetch("/api/refresh", {
        method: "POST",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      snapshot = await response.json();
      setSnapshot(snapshot, {
        loading: Boolean(snapshot.refreshing && !snapshot.items.length)
      });
    }
    state.offline = false;
    state.serverDown = false;
    const added = snapshot.items.filter((item) => !before.has(item.id)).length;
    if (snapshot.refreshing) showToast(added ? `${added} new, still updating` : "Updating in background");
    else showToast(added ? `${added} new stories` : "Refreshed — nothing new");
    await loadArchives();
  } catch {
    showToast("Refresh failed — showing latest snapshot");
    state.offline = !navigator.onLine;
    state.serverDown = navigator.onLine;
    renderStatus();
  } finally {
    elements.refreshButton.classList.remove("is-loading");
    elements.body.classList.remove("is-refreshing");
  }
}

async function selectDate(date) {
  if (!date || date === state.selectedDate) {
    elements.dateDialog.close?.();
    return;
  }
  try {
    const snapshot = await fetchFeed(date);
    setSnapshot(snapshot, { save: true });
    elements.dateDialog.close?.();
  } catch (error) {
    showToast(error.message || "No archive for that date");
  }
}

function stepDate(days) {
  const date = new Date(`${state.selectedDate}T12:00:00+08:00`);
  date.setUTCDate(date.getUTCDate() + days);
  const next = dateKeyShanghai(date);
  if (next > dateKeyShanghai(new Date())) return;
  selectDate(next);
}

function setupEventSource() {
  if (STATIC_MODE || !("EventSource" in window)) return;
  const source = new EventSource("/api/events");
  let reloadTimer = null;
  source.addEventListener("update", () => {
    const isToday = state.selectedDate === dateKeyShanghai(new Date());
    if (isToday && document.visibilityState === "visible") {
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        loadLatest({ silent: true }).catch(() => {});
      }, 450);
    }
  });
}

function setupNetworkRecovery() {
  window.addEventListener("online", () => {
    state.offline = false;
    state.serverDown = false;
    renderStatus();
    loadLatest({ silent: true }).catch(() => {});
  });
  window.addEventListener("offline", () => {
    state.offline = true;
    renderStatus();
  });
  document.addEventListener("visibilitychange", () => {
    const stale = Date.now() - state.lastFetchAt > 120_000;
    if (document.visibilityState === "visible" && stale) {
      loadLatest({ silent: true }).catch(() => {});
    }
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) loadLatest({ silent: true }).catch(() => {});
  });
  setInterval(() => {
    if (document.visibilityState === "visible" && Date.now() - state.lastFetchAt > 300_000) {
      loadLatest({ silent: true }).catch(() => {});
    }
  }, 60_000);
}

function setupInteractions() {
  elements.categoryNav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-group]");
    if (button) setGroup(button.dataset.group);
  });

  elements.mobileNav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mobile-group]");
    if (button) setGroup(button.dataset.mobileGroup);
  });

  elements.sourceFilterList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-source]");
    if (!button) return;
    const sourceId = button.dataset.source;
    if (!state.activeSources.size) {
      state.activeSources = new Set([sourceId]);
    } else if (state.activeSources.has(sourceId)) {
      state.activeSources.delete(sourceId);
      if (!state.activeSources.size) state.activeSources = new Set();
    } else {
      state.activeSources.add(sourceId);
    }
    render();
  });

  elements.sourceReset.addEventListener("click", () => {
    state.activeSources = new Set();
    render();
  });

  elements.savedFilter.addEventListener("click", () => {
    setScope(state.activeScope === "saved" ? "all" : "saved");
  });

  document.querySelectorAll(".segment").forEach((button) => {
    button.addEventListener("click", () => setScope(button.dataset.scope));
  });

  elements.searchInput.addEventListener("input", (event) => setQuery(event.target.value));
  elements.mobileSearchInput.addEventListener("input", (event) => setQuery(event.target.value));

  elements.searchToggle.addEventListener("click", () => {
    elements.searchInput.focus();
    elements.searchInput.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  elements.sortButton.addEventListener("click", () => {
    state.sort = state.sort === "desc" ? "asc" : "desc";
    elements.sortButton.querySelector("span").textContent =
      state.sort === "desc" ? "Latest first" : "Oldest first";
    render();
  });

  elements.refreshButton.addEventListener("click", manualRefresh);
  elements.themeToggle.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  elements.mobileFilterButton.addEventListener("click", () => {
    elements.body.classList.toggle("filters-open");
  });

  elements.body.addEventListener("click", (event) => {
    if (
      elements.body.classList.contains("filters-open") &&
      !event.target.closest("#filter-rail") &&
      !event.target.closest("#mobile-filter-button")
    ) {
      elements.body.classList.remove("filters-open");
    }
  });

  elements.newsList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const article = button.closest("[data-item-id]");
    const item = state.snapshot.items.find((candidate) => candidate.id === article?.dataset.itemId);
    if (!item) return;
    if (button.dataset.action === "save") toggleSaved(item.id);
    if (button.dataset.action === "share") shareItem(item);
  });

  document.addEventListener(
    "error",
    (event) => {
      if (event.target instanceof HTMLImageElement) {
        event.target.closest(".news-image")?.remove();
        event.target.remove();
      }
    },
    true
  );

  elements.clearFilters.addEventListener("click", clearFilters);
  elements.previousDate.addEventListener("click", () => stepDate(-1));
  elements.nextDate.addEventListener("click", () => stepDate(1));
  elements.dateButton.addEventListener("click", () => {
    renderArchives();
    if (typeof elements.dateDialog.showModal === "function") elements.dateDialog.showModal();
    else elements.dateDialog.setAttribute("open", "");
  });
  elements.dateDialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-date]");
    if (button) selectDate(button.dataset.date);
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      elements.searchInput.focus();
    }
    if (event.key === "Escape") elements.body.classList.remove("filters-open");
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          worker.postMessage({ type: "SKIP_WAITING" });
        }
      });
    });
  } catch {
    // The app still works without offline shell caching.
  }
}

async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    // Safari may decline the request; IndexedDB remains available.
  }
}

async function init() {
  initTheme();
  setupInteractions();
  renderArchives();
  render();

  const cached = await readSnapshotLocally();
  const extra = await fetchExtraSources();
  if (cached?.items?.length) {
    setSnapshot(extra ? mergeExtraSnapshot(cached, extra) : cached, { save: false });
  } else if (extra) {
    setSnapshot(mergeExtraSnapshot(emptySnapshot(), extra), { save: false });
  }

  requestPersistentStorage();
  registerServiceWorker();
  loadArchives();
  setupNetworkRecovery();
  setupEventSource();

  await loadLatest({ silent: true });
  if (state.snapshot.items.length) render();
}

if (location.protocol === "file:") {
  location.replace("http://localhost:4173/");
} else {
  init().catch((error) => {
    console.error(error);
    state.loading = false;
    render();
    showToast("Page failed to load — please refresh");
  });
}
