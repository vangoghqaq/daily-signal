import { clipText, makeId, parseDate, parseRss, stripHtml } from "./feed-parser.mjs";

export const GROUPS = [
  {
    id: "macro",
    label: "宏观数据",
    shortLabel: "宏观",
    description: "官方统计、政策发布与宏观脉络"
  },
  {
    id: "market",
    label: "市场情报",
    shortLabel: "市场",
    description: "市场要闻、产业与机构动态"
  },
  {
    id: "flash",
    label: "实时快讯",
    shortLabel: "快讯",
    description: "财经快讯与重大事件时间线"
  },
  {
    id: "general",
    label: "综合财经",
    shortLabel: "综合",
    description: "门户财经与深度报道"
  },
  {
    id: "overseas",
    label: "海外视野",
    shortLabel: "海外",
    description: "全球市场、政策与国际财经"
  }
];

export const SOURCES = [
  {
    id: "people_daily",
    name: "人民日报",
    shortName: "人民日报",
    group: "macro",
    kind: "党报",
    intervalMinutes: 30,
    limit: 40,
    siteUrl: "https://paper.people.com.cn/rmrb/pc/layout/",
    endpoints: [
      {
        adapter: "peoples_daily",
        label: "人民日报数字报头版",
        url: "https://paper.people.com.cn/rmrb/pc/layout/{date}/node_{node}.html",
        nodes: [1, 2, 3, 5, 6, 9, 13, 14, 17, 18]
      }
    ]
  },
  {
    id: "gov_cn",
    name: "中华人民共和国中央人民政府",
    shortName: "中国政府网",
    group: "macro",
    kind: "官方",
    intervalMinutes: 30,
    limit: 36,
    siteUrl: "https://www.gov.cn/",
    endpoints: [
      {
        adapter: "rss",
        label: "原创推荐 RSS",
        url: "https://www.gov.cn/pushinfo/v150203/rss.xml"
      }
    ]
  },
  {
    id: "nbs",
    name: "国家统计局",
    shortName: "统计局",
    group: "macro",
    kind: "官方",
    intervalMinutes: 60,
    limit: 24,
    siteUrl: "https://www.stats.gov.cn/sj/zxfb/",
    endpoints: [
      {
        adapter: "rss",
        url: "https://www.stats.gov.cn/sj/zxfb/rss.xml",
        label: "数据发布 RSS"
      }
    ]
  },
  {
    id: "eastmoney",
    name: "东方财富",
    shortName: "东财",
    group: "market",
    kind: "行情媒体",
    intervalMinutes: 12,
    limit: 36,
    siteUrl: "https://finance.eastmoney.com/",
    endpoints: [
      {
        adapter: "eastmoney",
        label: "东方财富新闻接口",
        url: "https://np-listapi.eastmoney.com/comm/web/getNewsByColumns?client=web&biz=web_news_col&column=345&order=1&needInteractData=0&page_index=1&page_size=36&req_trace=daily-finance-news"
      }
    ]
  },
  {
    id: "10jqka",
    name: "同花顺财经",
    shortName: "同花顺",
    group: "market",
    kind: "行情媒体",
    intervalMinutes: 12,
    limit: 36,
    siteUrl: "https://news.10jqka.com.cn/",
    endpoints: [
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/10jqka/realtimenews",
        proxy: true
      }
    ]
  },
  {
    id: "wallstreetcn",
    name: "华尔街见闻",
    shortName: "见闻",
    group: "flash",
    kind: "快讯",
    intervalMinutes: 8,
    limit: 48,
    siteUrl: "https://wallstreetcn.com/live/global",
    endpoints: [
      {
        adapter: "wallstreetcn",
        label: "全球快讯接口",
        url: "https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&client=pc&limit=48"
      }
    ]
  },
  {
    id: "jin10",
    name: "金十数据",
    shortName: "金十",
    group: "flash",
    kind: "快讯",
    intervalMinutes: 10,
    timeoutMs: 30_000,
    limit: 42,
    siteUrl: "https://www.jin10.com/",
    endpoints: [
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/jin10",
        proxy: true
      }
    ]
  },
  {
    id: "cls",
    name: "财联社",
    shortName: "财联社",
    group: "flash",
    kind: "快讯",
    intervalMinutes: 10,
    timeoutMs: 30_000,
    limit: 42,
    siteUrl: "https://www.cls.cn/telegraph",
    endpoints: [
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/cls/telegraph",
        proxy: true
      }
    ]
  },
  {
    id: "sina",
    name: "新浪财经",
    shortName: "新浪",
    group: "general",
    kind: "综合",
    intervalMinutes: 15,
    limit: 42,
    siteUrl: "https://finance.sina.com.cn/",
    endpoints: [
      {
        adapter: "sina",
        label: "财经滚动接口",
        url: "https://feed.mix.sina.com.cn/api/roll/get?pageid=153&lid=2516&k=&num=42&page=1"
      },
      {
        adapter: "rss",
        label: "财经 RSS",
        url: "https://rss.sina.com.cn/finance/rollnews.xml"
      }
    ]
  },
  {
    id: "tencent",
    name: "腾讯财经",
    shortName: "腾讯",
    group: "general",
    kind: "综合",
    intervalMinutes: 15,
    limit: 36,
    siteUrl: "https://finance.qq.com/",
    endpoints: [
      {
        adapter: "rss",
        label: "新闻 RSS",
        url: "https://news.qq.com/newsgn/rss_newsgn.xml"
      },
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/tencent/news",
        proxy: true
      }
    ]
  },
  {
    id: "reuters",
    name: "路透社",
    shortName: "路透",
    group: "overseas",
    kind: "海外",
    intervalMinutes: 30,
    limit: 32,
    siteUrl: "https://www.reuters.com/markets/",
    endpoints: [
      {
        adapter: "rss",
        label: "Business RSS",
        url: "https://feeds.reuters.com/reuters/businessNews"
      },
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/reuters/business",
        proxy: true
      }
    ]
  },
  {
    id: "bloomberg",
    name: "彭博社",
    shortName: "彭博",
    group: "overseas",
    kind: "海外",
    intervalMinutes: 30,
    limit: 32,
    siteUrl: "https://www.bloomberg.com/markets",
    endpoints: [
      {
        adapter: "rss",
        label: "Markets RSS",
        url: "https://feeds.bloomberg.com/markets/news.rss"
      },
      {
        adapter: "rss",
        label: "RSS 公共镜像",
        url: "https://rsshub.rssforever.com/bloomberg/markets",
        proxy: true
      }
    ]
  },
  {
    id: "ft",
    name: "金融时报",
    shortName: "FT",
    group: "overseas",
    kind: "海外",
    intervalMinutes: 30,
    limit: 28,
    siteUrl: "https://www.ft.com/",
    endpoints: [
      {
        adapter: "rss",
        label: "Home RSS",
        url: "https://www.ft.com/rss/home"
      },
      {
        adapter: "rss",
        label: "Global Economy RSS",
        url: "https://www.ft.com/global-economy?format=rss"
      }
    ]
  },
  {
    id: "cnbc",
    name: "CNBC Business",
    shortName: "CNBC",
    group: "overseas",
    kind: "海外",
    intervalMinutes: 30,
    limit: 30,
    siteUrl: "https://www.cnbc.com/business/",
    endpoints: [
      {
        adapter: "rss",
        label: "Business RSS",
        url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10001147"
      }
    ]
  },
  {
    id: "wsj",
    name: "华尔街日报",
    shortName: "WSJ",
    group: "overseas",
    kind: "海外",
    intervalMinutes: 30,
    limit: 28,
    siteUrl: "https://www.wsj.com/news/markets",
    endpoints: [
      {
        adapter: "rss",
        label: "Markets RSS",
        url: "https://feeds.a.dj.com/rss/RSSMarketsMain.xml"
      }
    ]
  }
];

const TAG_RULES = [
  ["宏观", /宏观|经济|物价|就业|财政|货币|GDP|CPI|PPI|PMI|工业增加值/i],
  ["政策", /政策|国务院|发改委|财政部|商务部|央行|监管|改革|条例|会议/i],
  ["美联储", /美联储|FOMC|鲍威尔|联邦基金|加息|降息|利率决议/i],
  ["A股", /A股|沪指|深成指|创业板|科创板|北交所|上交所|深交所/i],
  ["港股", /港股|恒生|港交所/i],
  ["美股", /美股|纳斯达克|标普|道琼斯|纽交所/i],
  ["科技", /科技|人工智能|AI|芯片|半导体|机器人|算力|互联网/i],
  ["能源", /能源|石油|原油|天然气|煤炭|电力|新能源/i],
  ["地产", /房地产|地产|楼市|住房|土地/i],
  ["外汇", /汇率|人民币|美元|外汇|离岸/i],
  ["大宗商品", /黄金|白银|铜|铁矿石|大豆|商品期货/i],
  ["海外", /美国|欧洲|欧盟|日本|英国|全球|国际市场|特朗普|白宫/i]
];

const IMPORTANT_RULES = [
  /国家统计局|国务院|中国人民银行|央行|财政部|商务部|发改委/i,
  /美联储|欧洲央行|日本央行|利率|加息|降息/i,
  /GDP|CPI|PPI|PMI|非农|失业率|通胀/i,
  /关税|贸易|制裁|协议|重大政策/i,
  /首次|历史新高|大跌|大涨|暴雷|暂停|宣布/i
];

function inferTags(item) {
  const haystack = `${item.title} ${item.summary}`;
  const tags = TAG_RULES.filter(([, pattern]) => pattern.test(haystack)).map(([tag]) => tag);
  return tags.slice(0, 4);
}

function importanceScore(item) {
  let score = 0;
  const haystack = `${item.title} ${item.summary}`;
  if (item.group === "macro") score += 3;
  if (item.group === "flash") score += 1;
  for (const pattern of IMPORTANT_RULES) {
    if (pattern.test(haystack)) score += 2;
  }
  if (item.title.length >= 12 && item.title.length <= 42) score += 1;
  if (item.image) score += 1;
  return score;
}

function normalizeUrl(url, source) {
  if (!url) return "";
  try {
    return new URL(url, source.siteUrl).toString();
  } catch {
    return "";
  }
}

export function normalizeItems(items, source) {
  const seen = new Set();
  return items
    .map((item) => {
      const title = stripHtml(item.title).replace(/\s+/g, " ").trim();
      const url = normalizeUrl(item.url, source);
      const id = item.id || makeId(source.id, url || title);
      const summary = clipText(item.summary || "", source.group === "flash" ? 260 : 420);
      return {
        ...item,
        id,
        sourceId: source.id,
        sourceName: source.name,
        group: source.group,
        kind: source.kind,
        title,
        summary,
        url,
        image: /^https?:\/\//i.test(item.image || "") ? item.image : "",
        publishedAt: item.publishedAt || new Date().toISOString()
      };
    })
    .filter((item) => item.title && item.title.length >= 4)
    .map((item) => ({
      ...item,
      tags: inferTags(item),
      important: false,
      importance: importanceScore(item)
    }))
    .filter((item) => {
      const key = item.url || `${item.title}|${item.publishedAt.slice(0, 10)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, source.limit || 40);
}

function pickPageSize(endpoint, source) {
  return endpoint.pageSize || source.limit || 30;
}

async function fetchText(url, source, context) {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(context.timeoutMs),
    headers: {
      Accept:
        "application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/html;q=0.8, */*;q=0.5",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
      "Cache-Control": "no-cache",
      Referer: source.siteUrl,
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15 DailyFinanceNews/1.0"
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > context.maxBytes) {
    throw new Error(`响应超过 ${Math.round(context.maxBytes / 1024 / 1024)}MB 上限`);
  }

  const text = await response.text();
  if (Buffer.byteLength(text, "utf8") > context.maxBytes) {
    throw new Error(`响应超过 ${Math.round(context.maxBytes / 1024 / 1024)}MB 上限`);
  }
  return text;
}

async function fetchJson(url, source, context) {
  const text = await fetchText(url, source, context);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("返回内容不是有效 JSON");
  }
}

async function parseEastmoney(endpoint, source, context) {
  const payload = await fetchJson(endpoint.url, source, context);
  const rows = payload?.data?.list;
  if (!Array.isArray(rows) || !rows.length) throw new Error("接口未返回新闻列表");

  const fetchedAt = new Date().toISOString();
  return rows.slice(0, pickPageSize(endpoint, source)).map((row) => ({
    id: makeId(source.id, row.code || row.uniqueUrl || row.url || row.title),
    sourceId: source.id,
    sourceName: source.name,
    group: source.group,
    kind: source.kind,
    title: stripHtml(row.title || ""),
    summary: clipText(row.summary || row.title || ""),
    url: row.uniqueUrl || row.url || "",
    image: row.image || "",
    publishedAt: parseDate(row.showTime, new Date(fetchedAt)),
    fetchedAt
  }));
}

async function parseSina(endpoint, source, context) {
  const payload = await fetchJson(endpoint.url, source, context);
  const rows = payload?.result?.data;
  if (!Array.isArray(rows) || !rows.length) throw new Error("接口未返回新闻列表");

  const fetchedAt = new Date().toISOString();
  return rows.slice(0, pickPageSize(endpoint, source)).map((row) => {
    const timestamp = Number(row.intime || row.ctime || row.mtime) * 1000;
    const image = Array.isArray(row.images) ? row.images[0]?.u : "";
    return {
      id: makeId(source.id, row.docid || row.url || row.title),
      sourceId: source.id,
      sourceName: source.name,
      group: source.group,
      kind: source.kind,
      title: stripHtml(row.title || ""),
      summary: clipText(row.intro || row.summary || row.wapsummary || ""),
      url: row.url || row.wapurl || "",
      image: image || "",
      publishedAt: Number.isFinite(timestamp)
        ? new Date(timestamp).toISOString()
        : new Date(fetchedAt).toISOString(),
      fetchedAt
    };
  });
}

async function parseWallstreetcn(endpoint, source, context) {
  const payload = await fetchJson(endpoint.url, source, context);
  const rows = payload?.data?.items;
  if (!Array.isArray(rows) || !rows.length) throw new Error("接口未返回快讯列表");

  const fetchedAt = new Date().toISOString();
  return rows.slice(0, pickPageSize(endpoint, source)).map((row) => ({
    id: makeId(source.id, row.id || row.uri || row.title),
    sourceId: source.id,
    sourceName: source.name,
    group: source.group,
    kind: source.kind,
    title: stripHtml(row.title || row.content_text || ""),
    summary: clipText(row.content_text || row.content || ""),
    url: row.uri || "",
    image: row.cover_images?.[0]?.uri || row.cover_images?.[0]?.url || "",
    publishedAt: new Date(Number(row.display_time || Date.now() / 1000) * 1000).toISOString(),
    fetchedAt
  }));
}

function dateStampInChina(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    compact: `${values.year}${values.month}${values.day}`,
    dashed: `${values.year}-${values.month}-${values.day}`
  };
}

async function settleWithConcurrency(values, concurrency, worker) {
  const results = new Array(values.length);
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, values.length) },
    async () => {
      while (cursor < values.length) {
        const index = cursor;
        cursor += 1;
        try {
          results[index] = { status: "fulfilled", value: await worker(values[index]) };
        } catch (reason) {
          results[index] = { status: "rejected", reason };
        }
      }
    }
  );
  await Promise.all(runners);
  return results;
}

async function parsePeoplesDaily(endpoint, source, context) {
  const errors = [];
  for (let daysBack = 0; daysBack < 2; daysBack += 1) {
    const editionDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
    const stamp = dateStampInChina(editionDate);
    const pageDate = `${stamp.compact.slice(0, 6)}/${stamp.compact.slice(6)}`;

    try {
      const items = [];
      const seen = new Set();
      const seenTitles = new Set();
      const nodes = endpoint.nodes?.length ? endpoint.nodes : [1];
      const results = await settleWithConcurrency(nodes, 4, async (node) => {
          const pageUrl = endpoint.url
            .replace("{date}", pageDate)
            .replace("{node}", String(node).padStart(2, "0"));
          return {
            pageUrl,
            html: await fetchText(pageUrl, source, context)
          };
        });

      for (const result of results) {
        if (result.status === "rejected") {
          errors.push(
            `${stamp.dashed}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`
          );
          continue;
        }

        const { pageUrl, html } = result.value;
        const linkPattern =
          /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

        for (const match of html.matchAll(linkPattern)) {
          const href = match[1] || match[2] || match[3] || "";
          if (!/\/content_\d+\.html(?:[?#].*)?$/i.test(href)) continue;
          const title = stripHtml(match[4]).replace(/\s+/g, " ").trim();
          if (!title || title.length < 4) continue;
          if (/^(本版责编|图片报道|广告|导读)(?:[：:\s]|$)/u.test(title)) continue;

          let url;
          try {
            url = new URL(href, pageUrl).toString();
          } catch {
            continue;
          }
          if (seen.has(url) || seenTitles.has(title)) continue;
          seen.add(url);
          seenTitles.add(title);

          items.push({
            id: makeId(source.id, url),
            sourceId: source.id,
            sourceName: source.name,
            group: source.group,
            kind: source.kind,
            title,
            summary: "",
            url,
            image: "",
            publishedAt: new Date(`${stamp.dashed}T06:00:00+08:00`).toISOString(),
            fetchedAt: new Date().toISOString()
          });
        }
      }

      if (items.length) return items;
      errors.push(`${stamp.dashed}: 页面中未找到头版文章`);
    } catch (error) {
      errors.push(`${stamp.dashed}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  throw new Error(errors.join("；"));
}

async function parseEndpoint(endpoint, source, context) {
  const endpointContext = {
    ...context,
    timeoutMs: endpoint.timeoutMs || source.timeoutMs || context.timeoutMs
  };
  switch (endpoint.adapter) {
    case "rss": {
      const xml = await fetchText(endpoint.url, source, endpointContext);
      return parseRss(xml, source, new Date().toISOString());
    }
    case "eastmoney":
      return parseEastmoney(endpoint, source, endpointContext);
    case "sina":
      return parseSina(endpoint, source, endpointContext);
    case "wallstreetcn":
      return parseWallstreetcn(endpoint, source, endpointContext);
    case "peoples_daily":
      return parsePeoplesDaily(endpoint, source, endpointContext);
    default:
      throw new Error(`未知适配器：${endpoint.adapter}`);
  }
}

export async function fetchSource(source, context) {
  const errors = [];
  for (const endpoint of source.endpoints) {
    try {
      const rawItems = await parseEndpoint(endpoint, source, context);
      const items = normalizeItems(rawItems, source);
      if (!items.length) throw new Error("未解析到有效新闻");
      return {
        items,
        endpoint: endpoint.label || endpoint.url,
        proxy: Boolean(endpoint.proxy)
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${endpoint.label || endpoint.url}: ${message}`);
    }
  }

  throw new Error(errors.join("；"));
}

export function publicSourceCatalog() {
  return SOURCES.map((source) => ({
    id: source.id,
    name: source.name,
    shortName: source.shortName,
    group: source.group,
    kind: source.kind,
    intervalMinutes: source.intervalMinutes,
    siteUrl: source.siteUrl
  }));
}
