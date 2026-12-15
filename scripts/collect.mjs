// One-shot collector for GitHub Actions.
//
// Reuses the exact source definitions/adapters from the local Mac server
// (lib/sources.mjs) and produces the same snapshot JSON shape the frontend
// already consumes (see data/latest.json). Run once per workflow execution:
//
//   node scripts/collect.mjs
//
// State between runs (per-source cache + daily archives) lives in ./data and
// is persisted by the workflow via actions/cache — nothing is committed back
// to the repository.

import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GROUPS, SOURCES, fetchSource } from "../lib/sources.mjs";

const ROOT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = process.env.DATA_DIR || join(ROOT_DIR, "data");
const ARCHIVE_DIR = join(DATA_DIR, "archive");
const SOURCE_CACHE_DIR = join(DATA_DIR, "source-cache");
const LATEST_FILE = join(DATA_DIR, "latest.json");
const ARCHIVES_FILE = join(DATA_DIR, "archives.json");

const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 15_000);
const MAX_BYTES = Number(process.env.MAX_RESPONSE_BYTES || 10 * 1024 * 1024);
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 30);
const SOURCE_CONCURRENCY = Number(process.env.SOURCE_CONCURRENCY || 4);
const SNAPSHOT_VERSION = 1;

const sourceCache = new Map();

function isoNow() {
  return new Date().toISOString();
}

function dateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function sourceCacheFile(sourceId) {
  return join(SOURCE_CACHE_DIR, `${sourceId}.json`);
}

async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return fallback;
    console.warn(`[collect] ignoring unreadable ${file}: ${error.message}`);
    return fallback;
  }
}

async function writeJsonAtomic(file, value) {
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

async function initState() {
  await Promise.all([
    mkdir(DATA_DIR, { recursive: true }),
    mkdir(ARCHIVE_DIR, { recursive: true }),
    mkdir(SOURCE_CACHE_DIR, { recursive: true })
  ]);
  await Promise.all(
    SOURCES.map(async (source) => {
      const cached = await readJson(sourceCacheFile(source.id));
      if (cached) sourceCache.set(source.id, cached);
    })
  );
}

function sourceStatus(source) {
  const cached = sourceCache.get(source.id);
  const itemCount = cached?.items?.length || 0;
  let state = "idle";
  if (cached?.lastError && itemCount) state = "cached";
  else if (cached?.lastError && !itemCount) state = "error";
  else if (cached?.lastSuccessAt && itemCount) state = "ok";

  const lastAttempt = cached?.lastAttemptAt ? Date.parse(cached.lastAttemptAt) : 0;
  const intervalMs = source.intervalMinutes * 60_000;
  return {
    id: source.id,
    name: source.name,
    shortName: source.shortName,
    group: source.group,
    kind: source.kind,
    state,
    itemCount,
    endpoint: cached?.endpoint || null,
    proxy: Boolean(cached?.proxy),
    lastAttemptAt: cached?.lastAttemptAt || null,
    lastSuccessAt: cached?.lastSuccessAt || null,
    nextRefreshAt: lastAttempt ? new Date(lastAttempt + intervalMs).toISOString() : isoNow(),
    intervalMinutes: source.intervalMinutes,
    consecutiveFailures: cached?.consecutiveFailures || 0,
    error: cached?.lastError || null
  };
}

function countBy(items, key) {
  return items.reduce((counts, item) => {
    const value = item[key] || "unknown";
    counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
}

// Identical ranking to server.mjs: dedupe by URL, newest first, mark up to
// two high-importance items per group as important.
function dedupeAndRank(items) {
  const seen = new Set();
  const deduped = [];

  for (const item of items) {
    const key = item.url
      ? item.url.replace(/^https?:/, "").replace(/[?#].*$/, "")
      : `${item.title}|${String(item.publishedAt).slice(0, 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({ ...item, important: false });
  }

  deduped.sort((a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0));

  const candidates = [...deduped]
    .filter((item) => Number(item.importance || 0) >= 4)
    .sort(
      (a, b) =>
        Number(b.importance || 0) - Number(a.importance || 0) ||
        Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0)
    );

  const groupCounts = new Map();
  const importantIds = new Set();
  for (const item of candidates) {
    const count = groupCounts.get(item.group) || 0;
    if (count >= 2) continue;
    importantIds.add(item.id);
    groupCounts.set(item.group, count + 1);
  }

  return deduped.map((item) => ({ ...item, important: importantIds.has(item.id) }));
}

function buildSnapshot() {
  const generatedAt = isoNow();
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const allItems = [];

  for (const source of SOURCES) {
    const cached = sourceCache.get(source.id);
    if (!Array.isArray(cached?.items)) continue;
    allItems.push(
      ...cached.items.filter((item) => {
        const published = Date.parse(item.publishedAt || 0);
        return !Number.isFinite(published) || published >= cutoff;
      })
    );
  }

  const items = dedupeAndRank(allItems);
  const statuses = SOURCES.map(sourceStatus);

  return {
    version: SNAPSHOT_VERSION,
    generatedAt,
    timezone: "Asia/Shanghai",
    date: dateKey(generatedAt),
    groupCatalog: GROUPS,
    sources: statuses,
    stats: {
      total: items.length,
      today: items.filter((item) => dateKey(item.publishedAt) === dateKey(generatedAt)).length,
      healthySources: statuses.filter((source) => source.state === "ok").length,
      cachedSources: statuses.filter((source) => source.state === "cached").length,
      errorSources: statuses.filter((source) => source.state === "error").length,
      sourceTotal: SOURCES.length,
      byGroup: countBy(items, "group"),
      bySource: countBy(items, "sourceId")
    },
    items
  };
}

async function runWithConcurrency(values, concurrency, worker) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      await worker(values[index], index);
    }
  });
  await Promise.all(workers);
}

async function refreshOne(source) {
  const current = sourceCache.get(source.id);
  const attemptAt = isoNow();
  try {
    const result = await fetchSource(source, {
      timeoutMs: REQUEST_TIMEOUT_MS,
      maxBytes: MAX_BYTES
    });
    const cache = {
      sourceId: source.id,
      lastAttemptAt: attemptAt,
      lastSuccessAt: isoNow(),
      lastError: null,
      consecutiveFailures: 0,
      endpoint: result.endpoint,
      proxy: result.proxy,
      items: result.items
    };
    sourceCache.set(source.id, cache);
    await writeJsonAtomic(sourceCacheFile(source.id), cache);
    console.log(`[collect] ok    ${source.id} (${result.items.length} items, ${result.endpoint})`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const cache = {
      ...(current || {}),
      sourceId: source.id,
      lastAttemptAt: attemptAt,
      lastError: message,
      consecutiveFailures: Number(current?.consecutiveFailures || 0) + 1
    };
    sourceCache.set(source.id, cache);
    await writeJsonAtomic(sourceCacheFile(source.id), cache);
    const kept = cache.items?.length || 0;
    console.warn(`[collect] FAIL  ${source.id} (kept ${kept} cached items): ${message}`);
    return false;
  }
}

async function pruneArchives() {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const files = await readdir(ARCHIVE_DIR).catch(() => []);
  await Promise.all(
    files
      .filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file))
      .map(async (file) => {
        const timestamp = Date.parse(file.replace(".json", ""));
        if (Number.isFinite(timestamp) && timestamp < cutoff) {
          await rm(join(ARCHIVE_DIR, file), { force: true });
        }
      })
  );
}

async function listArchives() {
  const files = await readdir(ARCHIVE_DIR).catch(() => []);
  return files
    .filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file))
    .map((file) => file.replace(".json", ""))
    .sort()
    .reverse();
}

async function main() {
  await initState();

  // The workflow runs every 30 minutes; refresh every source each run
  // (the local server's per-source intervals are 8–60 minutes, so this is
  // gentler on sources than the Mac collector, not harsher).
  const results = [];
  await runWithConcurrency(SOURCES, SOURCE_CONCURRENCY, async (source) => {
    results.push(await refreshOne(source));
  });

  const snapshot = buildSnapshot();

  if (!snapshot.items.length) {
    console.error("[collect] no items from any source and no cache — failing so the previous deployment stays live");
    process.exit(1);
  }

  // Merge into today's archive so items that roll off a source's front page
  // during the day stay available for that date (same as server.mjs).
  const archiveFile = join(ARCHIVE_DIR, `${snapshot.date}.json`);
  const previousArchive = await readJson(archiveFile);
  const archiveSnapshot = {
    ...snapshot,
    items: dedupeAndRank([...(previousArchive?.items || []), ...snapshot.items])
  };

  await Promise.all([
    writeJsonAtomic(LATEST_FILE, snapshot),
    writeJsonAtomic(archiveFile, archiveSnapshot)
  ]);
  await pruneArchives();
  await writeJsonAtomic(ARCHIVES_FILE, {
    dates: await listArchives(),
    retentionDays: RETENTION_DAYS
  });

  const ok = results.filter(Boolean).length;
  console.log(
    `[collect] done: ${ok}/${SOURCES.length} sources ok, ${snapshot.items.length} items, ` +
      `date=${snapshot.date}, generatedAt=${snapshot.generatedAt}`
  );
}

main().catch((error) => {
  console.error("[collect] fatal:", error);
  process.exit(1);
});
