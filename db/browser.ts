// The browser edition owns its tables and protocol. No rewrite can point a
// browser game at the desktop or original hosted room's replay.
import { relay, type BrowserClock } from "./relay.ts";

export const browserRoute = "/api/browser/v2/rooms";

// Workers can serve neighboring sockets on different isolates. A local
// hint is only a D1-confirmed clock and two cursors, scoped to one match.
// Never share sockets, promises, seat credentials, commands or private mail.
type Pulse = BrowserClock & {at:number};
const clocks = new WeakMap<D1Database,Map<string,Pulse>>();
function pulses(db:D1Database) {
  let map=clocks.get(db);
  if (!map) clocks.set(db,map=new Map());
  return map;
}
export function browserStore(db: D1Database) {
  const store = {
    prepare: (sql: string) => db.prepare(sql.replace(/\b(rooms|actions|desktop_signals)\b/g,
      name => name === "desktop_signals" ? "browser_signals" : "browser_" + name)),
    batch: db.batch.bind(db),
  } as D1Database;
  clocks.set(store,pulses(db));
  return store;
}

type Update = { ms:number; lead:number; more:boolean; events:{seq:number}[]; after?:number; signalBase?:number; signalCursor?:number };
const activeMs=45, quietMs=75, leaseMs=1100;
function remember(map:Map<string,Pulse>,clock:BrowserClock) {
  const key=clock.room, previous=map.get(key);
  if (previous && previous.ms>clock.ms) return;
  if (!previous && map.size>=256) map.delete(map.keys().next().value!);
  map.set(key,{...clock,at:Date.now()});
}

// D1 remains the sequencer across isolates. Push short leases of confirmed
// ticks instead of requiring each tab to make a separate HTTP round trip per
// update. The next authenticated sync renews the lease. Commands don't wait
// for a lease or a previous empty sync to finish.
export function watchRoom(socket: WebSocket, db: D1Database, url: string) {
  const hints=pulses(db);
  let generation = 0, inFlight = 0, closed = false, activeUntil=0;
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
      let data = payload, key="", ms=-Infinity;
      const end=Date.now()+leaseMs;
      for (let i = 0; i < 38; i++) {
        const before = Date.now();
        const hint = key && hints.get(key);
        let reply:Update, status=200;
        // Each lease starts with its own authenticated read. When another
        // connection already confirmed an empty suffix, reuse only its clock.
        // Anything new or unknown still takes the full authenticated path.
        if (hint && hint.ms>ms && before-hint.at<activeMs && hint.seq<=data.since &&
            (data.signalAfter===undefined || (hint.signal!==undefined && hint.signal<=data.signalAfter))) {
          reply={ms:hint.ms,lead:hint.lead,after:data.since,signalBase:data.signalAfter,events:[],more:false};
        } else {
          const response = await relay(db, new Request(url, {
            method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data),
          }), "browser", clock=>{key=clock.room;remember(hints,clock);});
          reply = await response.json() as Update;
          status=response.status;
        }
        if (closed || (i > 0 && generation !== lease)) break;
        socket.send(JSON.stringify([i === 0 ? id : 0, status, reply]));
        // Keep the faster cadence between successive right-clicks.
        if (reply.events?.length) activeUntil=Date.now()+1000;
        if (!lease || status!==200 || reply.more || generation !== lease) break;
        ms=reply.ms;
        const tail = reply.events?.at(-1);
        data = {op:"sync", token:payload.token, code:payload.code, protocol:2,
          since:tail?.seq ?? data.since, signalAfter:reply.signalCursor ?? data.signalAfter};
        // A committed order on this isolate wakes readers early. Independent
        // isolates poll faster while orders are flowing. Pace a long burst
        // so a socket never spends its read budget before the next renewal.
        const earliest=Math.max(Date.now()+8,end-leaseMs+(i-3)*30);
        const next=Math.max(earliest,before+(before<activeUntil?activeMs:quietMs));
        do {
          await new Promise(resolve=>setTimeout(resolve,Math.min(15,Math.max(1,next-Date.now()))));
          if (closed || generation!==lease || Date.now()>=end) return;
          const hint=hints.get(key);
          if (Date.now()>=earliest && hint?.changed && hint.ms>=ms &&
              (hint.seq>data.since || (hint.signal!==undefined && hint.signal>data.signalAfter))) break;
        } while(Date.now()<next);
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
  return relay(database, req, "browser", clock=>remember(pulses(database),clock));
}
