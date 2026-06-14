const { appendEvent, fingerprint } = require("../../lib/storage");
const { normalizePayload } = require("../../lib/normalize");

function authHeaders(req) {
  const token = req.headers.authorization || req.headers.Authorization || "";
  const expected = process.env.CRM_WEBHOOK_TOKEN || "";
  return { token, expected };
}

function forbidden(res, msg) {
  res.statusCode = 403;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ status: "forbidden", reason: msg }));
}

function badRequest(res, msg) {
  res.statusCode = 400;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ status: "bad_request", reason: msg }));
}

function json(res, obj) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ status: "ok", ...obj }));
}

module.exports = async function webhookHandler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    return res.end("method not allowed");
  }

  const { token, expected } = authHeaders(req);
  if (expected && token !== `Bearer ${expected}` && token !== expected) {
    return forbidden(res, "invalid token");
  }

  let payload = {};
  try {
    payload = await new Promise((resolve, reject) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch (err) {
          reject(err);
        }
      });
    });
  } catch (err) {
    return badRequest(res, `invalid json: ${err.message}`);
  }

  const normalized = normalizePayload(payload);
  if (!normalized || normalized.length === 0) {
    return badRequest(res, "no whatsapp event rows");
  }

  const enriched = [];
  for (const item of normalized) {
    if (!item.to && !item.from) {
      enriched.push({ reason: "missing to/from", event: item });
      continue;
    }
    item.event_id = fingerprint(item);
    item.ingested_via = "vercel-webhook";
    await appendEvent(item);
    enriched.push({ event_id: item.event_id, status: item.status, to: item.to, error_code: item.error_code, date: item.date });
  }
  return json(res, { received: enriched.length, events: enriched });
}
