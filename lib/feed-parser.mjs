import { createHash } from "node:crypto";

const ENTITY_MAP = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: "\"",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  mdash: "—",
  ndash: "–",
  hellip: "…"
};

export function decodeEntities(value = "") {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 16));
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 10));
      } catch {
        return "";
      }
    })
    .replace(/&([a-z]+);/gi, (match, entity) => ENTITY_MAP[entity.toLowerCase()] ?? match);
}

export function stripHtml(value = "") {
  return decodeEntities(
    String(value)
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
  ).trim();
}

export function clipText(value = "", maxLength = 480) {
  const text = stripHtml(value);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).replace(/[，,；;：:\s]+$/u, "")}…`;
}

function extractTag(block, names) {
  for (const name of names) {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = block.match(
      new RegExp(`<${escapedName}\\b[^>]*>([\\s\\S]*?)<\\/${escapedName}>`, "i")
    );
    if (match?.[1]) return match[1];
  }
  return "";
}

function extractAttribute(block, tagNames, attributeNames) {
  for (const tagName of tagNames) {
    const tagRegex = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
    for (const match of block.matchAll(tagRegex)) {
      for (const attributeName of attributeNames) {
        const attributeRegex = new RegExp(
          `${attributeName}\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))`,
          "i"
        );
        const attributeMatch = match[0].match(attributeRegex);
        const value = attributeMatch?.[1] ?? attributeMatch?.[2] ?? attributeMatch?.[3];
        if (value) return decodeEntities(value);
      }
    }
  }
  return "";
}

function extractLink(block) {
  const plainLink = extractTag(block, ["link"]);
  if (plainLink) {
    const cleanLink = stripHtml(plainLink);
    if (/^https?:\/\//i.test(cleanLink)) return cleanLink;
  }
  return extractAttribute(block, ["link", "atom:link"], ["href"]);
}

function extractImage(block) {
  const image = extractAttribute(
    block,
    ["media:content", "media:thumbnail", "enclosure", "image"],
    ["url", "href"]
  );
  if (/^https?:\/\//i.test(image)) return image;

  const description = extractTag(block, ["description", "content:encoded", "content", "summary"]);
  const imageMatch = description.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  const embedded = imageMatch?.[1] ?? imageMatch?.[2] ?? imageMatch?.[3] ?? "";
  return /^https?:\/\//i.test(embedded) ? decodeEntities(embedded) : "";
}

export function parseDate(value, fallback = new Date()) {
  const input = stripHtml(value);
  if (!input) return fallback.toISOString();

  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(input)
    ? `${input.replace(" ", "T")}+08:00`
    : input;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : fallback.toISOString();
}

export function makeId(...parts) {
  const key = parts
    .filter(Boolean)
    .map((part) => String(part).trim().toLowerCase())
    .join("|");
  return createHash("sha1").update(key).digest("hex").slice(0, 20);
}

export function parseRss(xml, source, fetchedAt = new Date().toISOString()) {
  const items = [];
  const itemMatches = String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1];
    const title = stripHtml(extractTag(block, ["title"]));
    if (!title) continue;

    const link = extractLink(block);
    const guid = stripHtml(extractTag(block, ["guid", "id"]));
    const description = extractTag(block, [
      "description",
      "content:encoded",
      "content",
      "summary"
    ]);
    const publishedAt = parseDate(
      extractTag(block, ["pubDate", "published", "updated", "dc:date"]),
      new Date(fetchedAt)
    );

    items.push({
      id: makeId(source.id, guid || link || title),
      sourceId: source.id,
      sourceName: source.name,
      group: source.group,
      kind: source.kind,
      title,
      summary: clipText(description),
      url: link,
      image: extractImage(block),
      publishedAt,
      fetchedAt
    });
  }

  if (items.length) return items;

  const entryMatches = String(xml).matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi);
  for (const match of entryMatches) {
    const block = match[1];
    const title = stripHtml(extractTag(block, ["title"]));
    if (!title) continue;
    const link = extractLink(block);
    const guid = stripHtml(extractTag(block, ["id"]));
    const description = extractTag(block, ["summary", "content"]);
    const publishedAt = parseDate(
      extractTag(block, ["published", "updated"]),
      new Date(fetchedAt)
    );

    items.push({
      id: makeId(source.id, guid || link || title),
      sourceId: source.id,
      sourceName: source.name,
      group: source.group,
      kind: source.kind,
      title,
      summary: clipText(description),
      url: link,
      image: extractImage(block),
      publishedAt,
      fetchedAt
    });
  }

  return items;
}
