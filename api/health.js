module.exports = function healthHandler(req, res) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify({
      status: "ok",
      service: "crm-wa-callback",
      environment: process.env.VERCEL_ENV || "local",
      hasWebhookToken: Boolean(process.env.CRM_WEBHOOK_TOKEN),
      hasMonitorToken: Boolean(process.env.CRM_MONITOR_TOKEN),
      hasKv: Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN),
      timestamp: new Date().toISOString(),
    }),
  );
};
