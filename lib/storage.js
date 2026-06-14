const crypto = require("crypto");

const KV_API_URL = process.env.KV_REST_API_URL;
const KV_API_TOKEN = process.env.KV_REST_API_TOKEN;
const QUEUE_KEY = "crm-wa-callback:events";
const PROCESSED_KEY = "crm-wa-callback:events:processed";

function sha1(value) {
  return crypto.createHash("sha1").update(String(value)).digest("hex");
}

async function kvGet(key) {
  if (!KV_API_URL || !KV_API_TOKEN) return null;
  const resp = await fetch(`${KV_API_URL}/get/${encodeURIComponent(key)}`, {
    headers: {
      Authorization: `Bearer ${KV_API_TOKEN}`,
    },
  });
  const body = await resp.text();
  if (!resp.ok) {
    throw new Error(`kv get failed ${resp.status}: ${body}`);
  }
  if (!body) return null;
  return JSON.parse(body);
}

async function kvSet(key, value, ttl) {
  if (!KV_API_URL || !KV_API_TOKEN) return null;
  const headers = {
    Authorization: `Bearer ${KV_API_TOKEN}`,
    "content-type": "application/json",
  };
  const payload = { value };
  if (ttl) payload.expires = Math.floor(Date.now() / 1000) + ttl;
  const resp = await fetch(`${KV_API_URL}/set/${encodeURIComponent(key)}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`kv set failed ${resp.status}: ${body}`);
  }
  return true;
}

function fallbackNow() {
  return globalThis.__crmWaFallbackQueue || (globalThis.__crmWaFallbackQueue = []);
}

function fallbackRead() {
  const queue = fallbackNow();
  return queue.slice(0);
}

function fallbackConsume(ids) {
  const set = new Set(ids);
  const queue = fallbackNow();
  const remaining = [];
  let consumed = 0;
  queue.forEach((item) => {
    if (set.has(item.event_id)) {
      consumed += 1;
    } else {
      remaining.push(item);
    }
  });
  globalThis.__crmWaFallbackQueue = remaining;
  return consumed;
}

async function appendEvent(event) {
  const bucket = await getQueue();
  bucket.unshift(event);
  if (bucket.length > 10000) bucket.length = 10000;
  await setQueue(bucket);
}

async function getQueue() {
  if (!KV_API_URL || !KV_API_TOKEN) return fallbackRead();
  const raw = await kvGet(QUEUE_KEY);
  if (!raw || !Array.isArray(raw.value)) return [];
  return raw.value;
}

async function setQueue(items) {
  if (!KV_API_URL || !KV_API_TOKEN) {
    // Keep last state for local fallback in process memory.
    globalThis.__crmWaFallbackQueue = items;
    return;
  }
  await kvSet(QUEUE_KEY, items);
}

async function popEvents(limit = 100, sinceIso = null) {
  const items = await getQueue();
  const filtered = sinceIso
    ? items.filter((item) => item.received_at >= sinceIso)
    : items;
  const normalized = filtered.slice(0, limit);
  return normalized;
}

async function ackEvents(eventIds) {
  if (!Array.isArray(eventIds) || eventIds.length === 0) return 0;
  const idSet = new Set(eventIds);
  const queue = await getQueue();
  const remaining = [];
  let kept = 0;
  queue.forEach((item) => {
    if (idSet.has(item.event_id)) {
      kept += 1;
    } else {
      remaining.push(item);
    }
  });
  await setQueue(remaining);
  if (!KV_API_URL || !KV_API_TOKEN) {
    fallbackConsume(eventIds);
  }
  if (KV_API_URL && KV_API_TOKEN) {
    await kvSet(PROCESSED_KEY, `${Date.now()}`, 3600);
  }
  return kept;
}

function fingerprint(row) {
  const raw = `${row.msg_id || row.msgId || ""}|${row.status || row.deliveryStatus || ""}|${row.error_code || row.errorCode || ""}|${row.date || ""}|${row.to || ""}|${row.from || ""}`;
  return sha1(raw);
}

module.exports = {
  appendEvent,
  popEvents,
  ackEvents,
  fingerprint,
};
