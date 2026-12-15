# Daily Signal — GitHub Pages edition

Live: https://vangoghqaq.github.io/daily-signal/

The cloud version of the Daily Signal morning finance brief. It runs
entirely on GitHub's free tier: **GitHub Actions collects the news every
30 minutes, GitHub Pages serves the site.** No Mac, no local server —
open the Pages URL on a phone over mobile data and it just works; add it
to the home screen and it behaves like an app (PWA manifest + icons).

The local Mac version (`server.mjs` + `localhost:4173`) keeps working
unchanged; this repo is a separate, static deployment of the same
frontend and the same collector code.

## How it works

```
GitHub Actions (cron */30)          GitHub Pages
┌─────────────────────────┐         ┌──────────────────────────────┐
│ node scripts/collect.mjs│  dist/  │ index.html  styles.css app.js│
│  ├─ lib/sources.mjs     │ ──────► │ data/latest.json             │
│  │   (15 sources)       │ deploy  │ data/archives.json           │
│  └─ data/ (cached)      │         │ data/archive/<date>.json     │
└─────────────────────────┘         └──────────────────────────────┘
```

- `scripts/collect.mjs` — one-shot collector. Reuses `lib/sources.mjs` /
  `lib/feed-parser.mjs` verbatim from the local server, fetches all 15
  sources (concurrency 4, per-source timeouts as configured), keeps the
  last good items for any source that fails, and writes:
  - `data/latest.json` — the snapshot (same JSON shape as the local API)
  - `data/archive/<YYYY-MM-DD>.json` — merged archive for that date
    (Asia/Shanghai), pruned after 30 days
  - `data/archives.json` — `{ dates, retentionDays }` for the date picker
  - `data/source-cache/<id>.json` — per-source last-good cache
- `.github/workflows/deploy.yml` — runs on cron (every 30 min),
  `workflow_dispatch` (manual), and push to `main`. It restores `data/`
  from `actions/cache`, collects, assembles `dist/` (`public/` + `data/`),
  and deploys with `actions/deploy-pages`.
- `public/` — the v11 English UI, adapted for static hosting:
  - All paths relative (`./data/latest.json`, `./sw.js`, `./icons/…`) so
    the site works under the project subpath
    `https://<user>.github.io/<repo>/`.
  - On non-localhost hostnames the app runs in **static mode**: reads
    `./data/latest.json` / `./data/archive/<date>.json`, the Refresh
    button re-fetches the latest published snapshot, no SSE
    (`/api/events`), and the status line reads
    “Updated · … · auto-refresh every 30 min” instead of claiming a
    service is offline.
  - On `localhost` it still talks to the Mac collector API first
    (`/api/feed`, `/api/refresh`, SSE) and only falls back to the static
    JSON files if the API is unreachable — so the same `public/` can be
    dropped back into the local site.
  - `extra-sources.json` (a stale Sept-2026 snapshot the local UI merges
    for 人民日报/中国政府网) is **not** merged in static mode; the cloud
    collector fetches those sources directly.

### Data persistence: actions/cache, not commits

Collector state (`data/`) is restored/saved via `actions/cache` with a
unique key per run and a `restore-keys` prefix, so each run starts from
the newest cache. Nothing is committed back to the repo.

Tradeoffs vs committing data to the repo:

- ✅ No history spam (a commit every 30 min), no `contents: write`
  permission needed, repo stays small.
- ⚠️ Caches are evicted after 7 days without use (and under the 10 GB
  repo limit). If that happens, the next run simply re-collects from
  scratch; daily archives older than the eviction are lost. With the
  30-minute cron running, eviction should not occur in practice.
- ⚠️ Scheduled workflows in public repos are auto-disabled after 60 days
  of repository inactivity. A manual run or any push re-enables them.

If archives ever become precious, switch to committing `data/archive/`
to a `data` branch — the collector output layout already supports it.

## Deploying (one-time setup)

1. Create a GitHub repository (public, for free Pages) and push this
   directory to its `main` branch.
2. In the repo: **Settings → Pages → Build and deployment → Source:
   “GitHub Actions”**.
3. **Actions** tab → “Collect news and deploy Daily Signal” →
   **Run workflow** (or wait for the next cron tick / push).
4. When the deploy job finishes, the site is live at
   `https://<user>.github.io/<repo>/`. On iPhone: open in Safari →
   Share → **Add to Home Screen**.

Notes:

- The cron schedule only runs from the default branch, and GitHub may
  delay scheduled runs by several minutes under load — “every 30 min”
  is approximate.
- Anyone with the URL can read the page. It contains only public news
  headlines; saved items stay in each visitor's browser storage.
- Some sources are fetched via public RSS mirrors (marked `proxy: true`
  in `lib/sources.mjs`), same as the local version. From GitHub's
  network a few China-based endpoints may behave differently than from
  home — check the Source Pulse panel after the first deploy; failed
  sources keep their last good items and show as cached/error.
- `github.io` reachability from mainland mobile networks can be
  inconsistent. If it is flaky, the same `dist/` output can be mirrored
  to another static host without code changes.

## Local testing

```bash
node scripts/collect.mjs   # fetch all sources, write data/
node scripts/serve.mjs     # http://127.0.0.1:8080/ (public/ + data/)
```

Node ≥ 20, no dependencies. `data/` and `dist/` are git-ignored.

## Layout

```
public/                 frontend (index.html, styles.css, app.js, sw.js,
                        manifest.webmanifest, icons/, extra-sources.json)
lib/                    source definitions + feed parser (shared with local)
scripts/collect.mjs     one-shot collector used by Actions
scripts/serve.mjs       tiny static server for local preview
.github/workflows/      cron collect + Pages deploy
data/                   generated; cached in Actions, git-ignored
```
