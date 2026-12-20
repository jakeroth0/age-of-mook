// The browser game and the installed game can use the same Worker without
// ever sharing a room, replay, or executable code.
import { relay } from "./relay.ts";

export const desktopRoute = "/api/desktop/v1/rooms";
const origin = "https://rooms.mook.invalid";

// All SQL in the relay is constant. Player data is bound *after* selecting
// the desktop tables. Native D1 statements pass through batch unchanged.
function desktopStore(db: D1Database) {
  return {
    prepare: (sql: string) => db.prepare(sql.replace(/\b(rooms|actions)\b/g, "desktop_$1")),
    batch: db.batch.bind(db),
  } as D1Database;
}

export async function desktopRequest(db: D1Database | undefined, request: Request): Promise<Response> {
  // Only the installed WebView's local origin needs browser access. The
  // relay separately authenticates seats on each authenticated operation.
  const headers = new Headers({ "Cache-Control": "no-store", "Vary": "Origin" });
  const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
  if (request.headers.get("Origin") !== origin) return error("Open Age of Mook for Windows.", 403);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Max-Age", "3600");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return error("Use POST.", 405);
  const length = Number(request.headers.get("Content-Length"));
  if (length > 16384) return error("Request too large.", 413);
  // Known-size requests use the normal path. Bound streamed bodies before
  // reading JSON, too, even if the edge omitted a Content-Length header.
  if (!length && request.body) {
    const reader = request.body.getReader();
    const bytes = new Uint8Array(16384);
    let used = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > bytes.length - used) {
        void reader.cancel();
        return error("Request too large.", 413);
      }
      bytes.set(value, used);
      used += value.length;
    }
    request = new Request(request.url, {
      method: "POST", headers: request.headers, body: bytes.subarray(0, used),
    });
  }
  const response = await relay(db && desktopStore(db), request, "desktop");
  headers.set("Content-Type", "application/json");
  return new Response(response.body, { status: response.status, headers });
}
