# CRM WA Callback

This repository receives WhatsApp delivery/incoming events from CRM-Messaging and
exposes a secure pull API for the Mac Mini CRM monitor to consume near real-time.

## Endpoints

- `POST /api/whatsapp/webhook`
  - Ingests CRM-Messaging events.
  - Optional header guard: `Authorization: Bearer <CRM_WEBHOOK_TOKEN>`.
  - Supports either CRM payload or `{ events: [...] }`.
- `GET /api/whatsapp/events`
  - Poll from Mac Mini.
  - Headers: `Authorization: Bearer <CRM_MONITOR_TOKEN>`.
  - Optional query params: `limit`, `since`.
- `POST /api/whatsapp/events`
  - Acknowledge processed event ids.
  - Body: `{ "eventIds": ["..."] }`.
  - Headers: `Authorization: Bearer <CRM_MONITOR_TOKEN>`.
- `GET /api/health`
  - Service readiness + config flags.

## Plan for Vercel + Mac Mini

1. Deploy this repo to Vercel.
2. Create Vercel KV and set environment vars:
   - `KV_REST_API_URL`
   - `KV_REST_API_TOKEN`
   - `CRM_WEBHOOK_TOKEN` (optional but recommended)
   - `CRM_MONITOR_TOKEN` (for Mac Mini polling)
3. Configure CRM-Messaging webhook URL to:
   `https://<vercel-domain>/api/whatsapp/webhook`
4. On Mac Mini, run the poller every 5 minutes (or shorter) against:
   `GET https://<vercel-domain>/api/whatsapp/events?limit=100`
5. Process events into your monitor:
   - classify `delivered/read/sent/failed/<error code>`
   - map `msg_id`/phone to `Pipelines`
   - for blocked failure codes (`131049`, `131048`, `131031`) shift to Email-first.
6. Acknowledge:
   - after successful processing, send event ids to `/api/whatsapp/events` with POST.

## Security and delivery model

- Vercel receives webhook publicly; keep token checks enabled.
- Mac Mini does not need to be publicly exposed.
- The webhook endpoint is append-only: never updates CRM records by itself.
- Polling provides eventual consistency if events are delayed.

## Local development

- `npm start` currently points to a simple health probe stub.
- Use any Node 18+ runtime.
