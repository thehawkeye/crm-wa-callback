const { popEvents, ackEvents } = require("../../lib/storage");
const { URL } = require("url");

function parseBearer(req) {
  const token = req.headers.authorization || req.headers.Authorization || "";
  return token.replace(/^Bearer\s+/i, "").trim();
}

function forbidden(res) {
  res.statusCode = 403;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ status: "forbidden" }));
}

function sendJSON(res, payload) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(payload));
}

module.exports = async function eventsHandler(req, res) {
  const parsedUrl = new URL(req.url, "http://localhost");
  const limit = Number.parseInt(parsedUrl.searchParams.get("limit") || "100", 10);
  const since = parsedUrl.searchParams.get("since") || "";

  const expected = process.env.CRM_MONITOR_TOKEN || "";
  if (expected && parseBearer(req) !== expected) {
    return forbidden(res);
  }

  if (req.method === "GET") {
    const events = await popEvents(limit, since || null);
    return sendJSON(res, { status: "ok", count: events.length, events });
  }

  if (req.method === "POST") {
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
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ status: "bad_request", error: err.message }));
    }
    const eventIds = Array.isArray(payload.eventIds) ? payload.eventIds : [];
    const acked = await ackEvents(eventIds);
    return sendJSON(res, { status: "ok", acked });
  }

  res.statusCode = 405;
  res.setHeader("Allow", "GET,POST");
  res.end("method not allowed");
};
