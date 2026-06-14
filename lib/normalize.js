function normalizePayload(payload) {
  if (!payload || typeof payload !== "object") return null;
  const list = Array.isArray(payload.events) ? payload.events : [payload];
  return list
    .map((row, idx) => {
      if (!row || typeof row !== "object") return null;
      const status = row.deliveryStatus || row.status;
      const errorCode = row.errorCode || row.error_code;
      const date = row.date || row.created_at || row.timestamp;
      if (!status && !errorCode && !row.msgId && !row.messageId) return null;
      return {
        event_id: row.eventId || row.id || `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        channel: row.channel || "whatsapp",
        direction: row.direction || "OUTGOING",
        status,
        error_code: errorCode || null,
        msg_id: row.msgId || row.messageId,
        to: row.to || row.phone,
        from: row.from,
        message: row.message,
        date,
        template: row.template || null,
        delivered: status === "DELIVERED" || status === "delivered",
        raw: row,
        received_at: new Date().toISOString(),
      };
    })
    .filter(Boolean);
}

module.exports = { normalizePayload };
