// The browser edition owns its tables and protocol. No rewrite can point a
// browser game at the desktop or original hosted room's replay.
import { relay } from "./relay.ts";

export const browserRoute = "/api/browser/v2/rooms";
export function browserStore(db: D1Database) {
  return {
    prepare: (sql: string) => db.prepare(sql.replace(/\b(rooms|actions|desktop_signals)\b/g,
      name => name === "desktop_signals" ? "browser_signals" : "browser_" + name)),
    batch: db.batch.bind(db),
  } as D1Database;
}

// D1 remains the sequencer across isolates. Push short leases of confirmed
// ticks instead of requiring each tab to make a separate HTTP round trip per
// update. The next authenticated sync renews the lease. Commands don't wait
// for a lease or a previous empty sync to finish.
export function watchRoom(socket: WebSocket, db: D1Database, url: string) {
  let generation = 0, inFlight = 0, closed = false;
  const stop = () => { closed = true; generation++; };
  const shutdown = () => { stop(); try { socket.close(4001, "Resume over HTTPS"); } catch {} };
  socket.addEventListener("close", stop);
  socket.addEventListener("error", stop);
  socket.addEventListener("message", async e => {
    if (closed) return;
    if (typeof e.data !== "string" || e.data.length > 17000 || inFlight >= 6) return shutdown();
    inFlight++;
    try {
      const [id, watch, payload] = JSON.parse(e.data);
      if (!Number.isSafeInteger(id) || id <= 0 || payload?.op !== "sync") return shutdown();
      const lease = watch === true ? ++generation : 0;
      let data = payload;
      for (let i = 0; i < 14; i++) {
        const before = Date.now();
        const response = await relay(db, new Request(url, {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data),
        }), "browser");
        type Update = { more?: boolean; events?: { seq: number }[]; signalCursor?: number };
        const reply = await response.json() as Update;
        if (closed || (i > 0 && generation !== lease)) break;
        socket.send(JSON.stringify([i === 0 ? id : 0, response.status, reply]));
        if (!lease || !response.ok || reply.more || generation !== lease || i === 13) break;
        const tail = reply.events?.at(-1);
        data = {op:"sync", token:payload.token, code:payload.code, protocol:2,
          since:tail?.seq ?? data.since, signalAfter:reply.signalCursor ?? data.signalAfter};
        await new Promise(resolve => setTimeout(resolve, Math.max(15, 80 - (Date.now() - before))));
        if (closed || generation !== lease) break;
      }
    } catch { shutdown(); }
    finally { inFlight--; }
  });
}

export async function browserRequest(db: D1Database | undefined, req: Request): Promise<Response> {
  const error = (status: number, message: string) =>
    Response.json({ error:message }, { status, headers:{"Cache-Control":"no-store"} });
  if (!db) return error(503, "Browser rooms are unavailable.");
  const database = browserStore(db);
  if (req.method === "GET" && req.headers.get("Upgrade")?.toLowerCase() === "websocket") {
    if (req.headers.get("Origin") !== new URL(req.url).origin) return error(403, "Open an invitation from the game.");
    if (typeof WebSocketPair === "undefined") return error(503, "Use HTTPS.");
    const pair = new WebSocketPair();
    pair[1].accept();
    watchRoom(pair[1], database, req.url);
    return new Response(null, { status:101, webSocket:pair[0] });
  }
  if (req.method !== "POST") return error(405, "Use POST.");
  return relay(database, req, "browser");
}
