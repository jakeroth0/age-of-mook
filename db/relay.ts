// D1 provides a single order and clock for all browsers. A match has no
// privileged host after launch. Closing its creator's tab cannot stop play.
import { PALETTE, colorName, resolveColors } from "../public/game/colors.js";

import { RESEARCH } from "../public/game/paths.js";
import { isTaunt } from "../public/game/taunts.js";

const botNames: Record<string, string> = {
  mooks: "Heron", burd: "Burd", mooch: "Mooch", salmon: "Salmon", husky: "Husky", josh: "Josh", davis: "Davis",
};
const clans = Object.keys(botNames);
const originalClans = ["mooks", "burd", "mooch", "salmon", "husky"];
const maps = ["valley", "river", "isles", "campus", "pond", "woods", "ranges", "pass", "gorge", "hills", "deepwood", "crown"];
const levels = ["easy", "standard", "hard"];
const hour = 3_600_000;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const expired = "Room closed or expired. Create a new room to play again.";
const missing = "Your seat is no longer in this room.";
const clock = "CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)";
const page = 100;
type Data = Record<string, unknown>;
type Transport = "internet" | "lan" | "desktop" | "browser";
const hosted = (transport: Transport) => transport === "browser" || transport === "desktop";
const formats = { ffa: [], "2v2": [1, 2], "3v3": [1, 2], "2v2v2": [1, 2, 3], "4v2": [1, 2], coop: [1, 2] };
type Format = keyof typeof formats;
type Human = { name: string; autoName?: boolean; faction: string; token: string; ref: string; team?: number; color?: string };
type Lobby = { format?: Format; objectives?: boolean; landmarks?: boolean; members: Human[]; bots: number; pool?: string[]; map: string; difficulty: string; seed: number; rules?: number };
type Room = { code: string; revision: number; started: number | null; lobby: string };

class Issue extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
function validObject(value: unknown): value is Data {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
// Which rules a player's copy of the game follows. Older copies never say.
function ruleset(data: Data) {
  return typeof data.rules === "number" && Number.isSafeInteger(data.rules) && data.rules > 0 ? data.rules : 0;
}
function validUUID(v: unknown): v is string {
  return typeof v === "string" && uuid.test(v);
}
// A manual color reserves that swatch for one human. Automatic seats and bots
// get their colors from the full roster, even after a clan switch or a kick.
function chooseColor(value: unknown, humans: Human[], self?: Human) {
  if (value === "auto") return undefined;
  if (typeof value !== "string" || !PALETTE.includes(value)) throw new Issue("Choose a valid army color.");
  if (humans.some(p => p !== self && p.color === value)) {
    throw new Issue(colorName(value) + " is taken. Choose another color or Auto.", 409);
  }
  return value;
}
function member(data: Data, token: string, humans: Human[] = []): Human {
  const name = typeof data.name === "string" ?
    Array.from(data.name.replace(/[<>&"\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "").trim()).slice(0, 18).join("") : "";
  if (!name) throw new Issue("Enter a player name.");
  if (typeof data.faction !== "string" || !clans.includes(data.faction)) throw new Issue("Choose a clan.");
  const color = data.color === undefined ? undefined : chooseColor(data.color, humans);
  return { name, autoName: data.autoName === true, faction: data.faction, token, ref: crypto.randomUUID(), color };
}
// Persist only human assignments. A new join replaces a bot on the least
// populated side without changing the team (or seat order) of existing players.
function teams(lobby: Lobby): number[] { return formats[lobby.format ?? "ffa"]; }
function sideSize(lobby: Lobby) { return lobby.format === "3v3" ? 3 : 2; }
function capacity(lobby: Lobby) { return lobby.format === "2v2" ? 4 : 6; }
// Friends against computers always leaves one seat for a computer. The host
// asks for a number of them, and friends take their seats when it gets full.
function humanLimit(lobby: Lobby) { return lobby.format === "4v2" ? 4 : lobby.format === "coop" ? 5 : capacity(lobby); }
function computerCount(lobby: Lobby) {
  const remaining = capacity(lobby) - lobby.members.length;
  return teams(lobby).length && lobby.format !== "coop" ? remaining : Math.min(lobby.bots, remaining);
}
function changeComputers(lobby: Lobby, data: Data) {
  if (lobby.format !== "coop") throw new Issue("Only a friends vs computers room can change its computers.");
  const { bots, difficulty } = data;
  if (bots === undefined && difficulty === undefined) throw new Issue("Choose the number of computers or their difficulty.");
  if (bots !== undefined) {
    if (typeof bots !== "number" || !Number.isInteger(bots) || bots < 1 || bots > 5) throw new Issue("Choose one to five computers.");
    if (bots > capacity(lobby) - lobby.members.length) throw new Issue("All six seats are taken.", 409);
    lobby.bots = bots;
  }
  if (difficulty !== undefined) {
    if (typeof difficulty !== "string" || !levels.includes(difficulty)) throw new Issue("Choose a difficulty.");
    lobby.difficulty = difficulty;
  }
}
function chooseSide(lobby: Lobby, seats: {team?: number}[], requested?: unknown) {
  if (lobby.format === "coop") {
    if (requested !== undefined && requested !== 1) throw new Issue("Friends share one team against the computers.");
    return 1;
  }
  if (lobby.format === "4v2") {
    if (requested !== undefined && requested !== 1) throw new Issue("Friends play on Team 1 in 4v2 co-op.");
    // Human joins stop at four. Then fill any gaps before the two AI opponents.
    return seats.length < 4 ? 1 : 2;
  }
  const sides = teams(lobby);
  if (!sides.length) {
    if (requested !== undefined) throw new Issue("Free-for-all has no teams.");
    return undefined;
  }
  const count = (side: number) => seats.filter(p => p.team === side).length;
  if (requested !== undefined) {
    if (typeof requested !== "number" || !sides.includes(requested)) throw new Issue("Choose a valid team.");
    if (count(requested) >= sideSize(lobby)) throw new Issue("That team is full.", 409);
    return requested;
  }
  return sides.reduce((best, side) => count(side) < count(best) ? side : best);
}
function changeSide(lobby: Lobby, pid: number, data: Data) {
  if (lobby.format === "4v2") throw new Issue("Teams are fixed in 4v2 co-op.");
  if (lobby.format === "coop") throw new Issue("Friends share one team against the computers.");
  if (!teams(lobby).length || typeof data.team !== "number" || !teams(lobby).includes(data.team)) {
    throw new Issue("Choose a valid team.");
  }
  const player = data.ref === undefined ? lobby.members[pid] : lobby.members.find(p => p.ref === data.ref);
  if (!player) throw new Issue("That player left the room.", 409);
  if (pid !== 0 && (player !== lobby.members[pid] || data.swap !== undefined)) {
    throw new Issue("Only the host can move another player.", 403);
  }
  if (player.team === data.team) return;
  if (data.swap !== undefined) {
    const other = lobby.members.find(p => p.ref === data.swap);
    if (!other || other.team !== data.team) throw new Issue("That seat changed. Choose again.", 409);
    other.team = player.team;
    player.team = data.team;
  } else {
    player.team = chooseSide(lobby, lobby.members, data.team);
  }
}
function info(code: string, lobby: Lobby, pid: number, started: boolean) {
  const players = lobby.members.map(({ name, autoName, faction, ref, team, color }) => ({
    name: autoName ? "Mook " + botNames[faction] : name, faction, ref, team, color, bot: false
  }));
  const count = computerCount(lobby);
  // Bot factions are part of the replay. Never substitute a newly introduced
  // clan for a bot already playing in an older room.
  const pool = lobby.pool ?? originalClans;
  const choices = pool.filter(c => !players.some(p => p.faction === c)).concat(pool.filter(c => players.some(p => p.faction === c)));
  for (let i = 0; i < count; i++) {
    const faction = choices[i];
    players.push({ name: "Bot " + botNames[faction], faction, bot: true, color: undefined, ref: "bot" + i, team: lobby.format === "coop" ? 2 : chooseSide(lobby, players) });
  }
  const colors = resolveColors(players);
  const roster = players.map((p, i) => ({ ...p, color: colors[i], manualColor: !!p.color }));
  // Preserve pre-landmark rooms exactly. A reload must reproduce the same
  // advancement rules used when the host generated the match seed.
  return { code, ...(lobby.landmarks === true ? { landmarks:true } : {}),
    objectives: lobby.objectives === true, players: roster, format: lobby.format ?? "ffa", bots: count, map: lobby.map, difficulty: lobby.difficulty,
    seed: lobby.seed, started, pid, host: pid === 0 };
}

// A client may submit intentions, never another seat number, a game tick,
// or edits to the running game. The simulation checks ownership and cost.
const queueable = new Set(["target", "move", "attackMove", "patrol", "hold", "build"]);
function validCommand(c: unknown): boolean {
  if (!validObject(c) || typeof c.kind !== "string") return false;
  if (c.append !== undefined && (typeof c.append !== "boolean" || !queueable.has(c.kind))) return false;
  const id = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
  const coord = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 512;
  const pos = coord(c.x) && coord(c.y);
  const units = Array.isArray(c.ids) && c.ids.length > 0 && c.ids.length <= 200 && c.ids.every(id);
  switch (c.kind) {
    case "move": case "attackMove": case "patrol": return units && pos;
    case "target": return units && id(c.target) && (c.repair === undefined || typeof c.repair === "boolean");
    case "stop": case "hold": return units;
    case "rally": return id(c.id) && pos && (c.target === undefined || id(c.target));
    case "cancel": return id(c.id) && (c.type === undefined || validCommand({ kind: "train", id: c.id, type: c.type }));
    case "power": return pos;
    case "cycle": case "spell":
      return typeof c.slot === "number" && Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 3 &&
        typeof c.card === "number" && Number.isInteger(c.card) && c.card >= 0 && c.card < 6 &&
        (c.kind === "cycle" || pos);
    case "surrender": return true;
    case "unload": return id(c.id);
    case "build": {
      const line = c.x2 !== undefined || c.y2 !== undefined;
      if (line && (!(c.type === "wall" || c.type === "palisade") || !coord(c.x2) || !coord(c.y2))) return false;
      return units && pos && typeof c.type === "string" && [
        "house", "barracks", "range", "stable", "tower", "workshop", "market", "monastery", "mill",
        "mine", "school", "farm", "gate", "palisade", "wall", "stonegate", "castle", "blacksmith", "monument",
        "landmark2a", "landmark2b", "landmark3a", "landmark3b"
      ].includes(c.type);
    }
    case "train":
      if (!id(c.id) || typeof c.type !== "string") return false;
      if (["age", "age3"].includes(c.type)) return c.branch === undefined || c.branch === 0 || c.branch === 1;
      return c.branch === undefined && (Object.hasOwn(RESEARCH,c.type) ||
        ["worker", "scout", "spear", "archer", "rider", "siege", "monk", "trader", "tools", "guard", "crossbow", "ram", "behemoth", "planeswalker"].includes(c.type));
    default: return false;
  }
}

// LAN messages never enter the command log or SQLite. Each local host owns a
// bounded, short-lived queue. A roster ref survives seat renumbering, unlike a
// player index, and changes when someone leaves and rejoins with the same name.
type Signal = {
  nonce: string; sender: string; recipients: string[]; team?: number;
  at: number; seq: number; event: Data
};
const mailboxes = new WeakMap<D1Database, Map<string, Signal[]>>();
const lifetime = 30_000;
function cursor(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
function pendingSignals(db: D1Database, code: string, after: unknown) {
  const queue = mailboxes.get(db)?.get(code);
  if (!queue?.length || after === undefined) return;
  if (queue[queue.length - 1].at + lifetime <= Date.now()) {
    mailboxes.get(db)?.delete(code);
    return;
  }
  if (queue[queue.length - 1].seq > cursor(after)) return queue;
}
function visibleSignals(queue: Omit<Signal, "nonce">[], lobby: Lobby, pid: number, after: unknown) {
  const member = lobby.members[pid];
  const now = Date.now();
  const signals = [];
  for (const item of queue) {
    if (item.seq <= cursor(after) || !item.recipients.includes(member.ref)) continue;
    if (item.team !== undefined && item.team !== member.team) continue;
    const author = lobby.members.findIndex(m => m.ref === item.sender);
    if (author < 0) continue;
    const age = now - item.at;
    if (age >= (item.event.kind === "ping" ? 5000 : item.event.kind === "taunt" ? 8000 : lifetime)) continue;
    signals.push({ ...item.event, pid:author, seq:item.seq });
  }
  return { signals, signalCursor: queue[queue.length - 1].seq };
}

// An internet match may use a different worker on every poll. Read the
// short-lived mailbox in the same D1 batch as the roster or command log,
// never mixing messages from one roster with permissions from another.
type Mail = { seq: number; sent: number; sender: string; body: string; lobby: string };
function inbox(db: D1Database, code: string, after: unknown) {
  return db.prepare(`SELECT s.seq, s.sent, s.sender, s.body, r.lobby
    FROM desktop_signals s JOIN rooms r ON r.code=s.code
    WHERE s.code=? AND s.seq>? AND s.sent>?
    ORDER BY s.seq DESC LIMIT ?`).bind(code, cursor(after), Date.now() - lifetime, after === "latest" ? 1 : 256);
}
function desktopQueue(rows: Mail[]) {
  if (!rows.length) return;
  return rows.reverse().map(({ seq, sent, sender, body }) => ({
    seq, at: sent, sender, ...JSON.parse(body) as Pick<Signal, "event" | "team" | "recipients">
  }));
}
function pruneMail(db: D1Database, now: number) {
  return db.prepare(`DELETE FROM desktop_signals WHERE seq IN
    (SELECT seq FROM desktop_signals WHERE sent<=? ORDER BY sent LIMIT 64)`).bind(now - lifetime);
}
async function storeSignal(db: D1Database, code: string, revision: number, item: Omit<Signal, "seq">) {
  const { sender, nonce, at, ...message } = item;
  // Check the roster revision AND the burst limit at insert time. A kick,
  // team move or concurrent send cannot race ahead of a stale permission check.
  const insert = db.prepare(`INSERT INTO desktop_signals(code, sender, nonce, sent, body)
    SELECT r.code, ?, ?, ?, ? FROM rooms r
    WHERE r.code=? AND r.revision=? AND r.expires>?
      AND (SELECT COUNT(*) FROM desktop_signals WHERE code=r.code AND sender=? AND sent>?) < 5
    ON CONFLICT(code,sender,nonce) DO NOTHING`)
    .bind(sender, nonce, at, JSON.stringify(message), code, revision, at, sender, at - 4000);
  // Read back by nonce for a lost POST response or a concurrent retry.
  const check = db.prepare(`SELECT r.revision, s.seq FROM rooms r LEFT JOIN desktop_signals s
    ON r.code=s.code AND s.sender=? AND s.nonce=? WHERE r.code=?`).bind(sender, nonce, code);
  const [, , accepted] = await db.batch<{revision:number; seq:number | null}>([pruneMail(db, at), insert, check]);
  const row = accepted.results[0];
  if (!row) throw new Issue(expired, 410);
  if (row.seq !== null) return reply({ok:true});
  if (row.revision !== revision) throw new Issue("The team changed. Send again.", 409);
  throw new Issue("Wait a moment before sending another message.", 429);
}

async function sendSignal(db: D1Database, code: string, token: string, data: Data, desktop: boolean) {
  const { signal, nonce } = data;
  if (!validUUID(nonce) || !validObject(signal)) throw new Issue("Invalid message.");
  const row = await db.prepare("SELECT revision, started, lobby FROM rooms WHERE code=? AND expires>?")
    .bind(code, Date.now()).first<Room>();
  if (!row) throw new Issue(expired, 410);
  const lobby: Lobby = JSON.parse(row.lobby);
  const pid = lobby.members.findIndex(m => m.token === token);
  if (pid < 0) throw new Issue(missing, 403);
  const me = lobby.members[pid];
  const now = Date.now();
  const queue = desktop ? [] : (mailboxes.get(db)?.get(code) ?? []).filter(item => now - item.at < lifetime);
  const own = queue.filter(item => item.sender === me.ref);
  // A lost POST reply can be retried with the original nonce, even if the
  // sender has since moved teams or run into the burst limit.
  if (own.some(item => item.nonce === nonce)) return reply({ok:true});
  if (own.filter(item => now - item.at < 4000).length >= 5) throw new Issue("Wait a moment before sending another message.", 429);
  const { kind, scope } = signal;
  if (scope !== "team" && scope !== "all") throw new Issue("Choose team or all chat.");
  if (scope === "team" && (!teams(lobby).length || !me.team)) throw new Issue("Use a personal ping in a free-for-all.");
  if (scope === "team" && data.team !== undefined && data.team !== me.team) throw new Issue("Your team changed. Send again.", 409);
  // Reconstruct the event. No client-supplied nickname, seat or recipients
  // are accepted and no private tokens or deduplication keys go on the wire.
  const event: Data = { name:me.autoName ? "Mook " + botNames[me.faction] : me.name, kind, scope };
  if (kind === "chat") {
    const text = typeof signal.text === "string"
      ? signal.text.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2066-\u2069]/g, " ").trim() : "";
    if (!text || Array.from(text).length > 180) throw new Issue("Enter a message of up to 180 characters.");
    event.text = text;
  } else if (kind === "taunt") {
    if (!isTaunt(signal.id)) throw new Issue("Unknown taunt number.");
    event.id = signal.id;
  } else if (kind === "ping") {
    const coord = (v: unknown) => typeof v === "number" && v >= 0 && v < 80;
    if (row.started === null || scope !== "team" || !coord(signal.x) || !coord(signal.y) ||
        typeof signal.type !== "string" || !["attention","attack","defend","gather"].includes(signal.type))
      throw new Issue("Choose a team ping on the battlefield.");
    Object.assign(event, { type:signal.type, x:signal.x, y:signal.y });
  } else throw new Issue("Unknown message type.");
  const team = scope === "team" ? me.team : undefined;
  const recipients = lobby.members.filter(m => team === undefined || m.team === team).map(m => m.ref);
  if (desktop) return storeSignal(db, code, row.revision, { nonce, sender:me.ref, recipients, team, at:now, event });
  let boxes = mailboxes.get(db);
  if (!boxes) { boxes = new Map(); mailboxes.set(db, boxes); }
  const seq = Math.max(now, (queue[queue.length - 1]?.seq ?? 0) + 1);
  queue.push({ nonce, sender:me.ref, recipients, team, at:now, seq, event });
  boxes.delete(code);
  if (boxes.size >= 128) boxes.delete(boxes.keys().next().value!);
  boxes.set(code, queue.slice(-256));
  return reply({ok:true});
}

// Reports are observations only. The authoritative state is always rebuilt
// from the original seed and replay, never copied from another player's tab.
// Numeric measurements only, keyed by the server's match and authenticated
// seat. The table intentionally outlives the replay and never stores tokens.
const counters = ["revision","ticks","finished","refreshes","ping_samples","orders","peer_batches","http_samples","checks","desyncs","reconnects","socket_drops","up_bytes","down_bytes"] as const;
const timings = ["ping_ms","ping_p95","jitter_p95","order_ms","order_p95","relay_ms","relay_p95","fps","fps_low","tick_tenths","buffer_ms"] as const;
const metrics = [...counters, ...timings];
async function performanceReport(db: D1Database, code: string, token: string, data: Data) {
  const owner = await db.prepare(`SELECT r.started, json_extract(r.lobby,'$.seed') AS id,
      json_array_length(r.lobby,'$.members') AS humans, CAST(m.key AS INTEGER) AS seat
    FROM rooms r, json_each(r.lobby,'$.members') m
    WHERE r.code=? AND r.expires>${clock} AND r.started IS NOT NULL
      AND json_extract(m.value,'$.token')=? LIMIT 1`).bind(code, token)
    .first<{started:number; id:number; humans:number; seat:number}>();
  if (!owner || owner.humans < 2) throw new Issue(missing, 403);
  if (data.op === "reports") {
    const rows = await db.prepare(`SELECT * FROM browser_network
      WHERE started=? AND match_id=? ORDER BY seat LIMIT 6`).bind(owner.started, owner.id).all();
    return reply({ reports:rows.results });
  }
  const values = data.stats;
  const integer = (v:unknown, max:number) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
  if (!validObject(values) || Object.keys(values).length !== metrics.length ||
      !counters.every(k => integer(values[k], 1e12)) ||
      !timings.every(k => values[k] === null || integer(values[k], 60000)) ||
      !integer(values.finished, 1) || !integer(values.ticks, 110000) ||
      !integer(values.revision, 1000000) || !values.revision) throw new Issue("Invalid network report.");
  // Overlapping pagehide, periodic and end-of-game writes can arrive out of
  // order. Only accept a newer cumulative sample, never append duplicate rows.
  const write = db.prepare(`INSERT INTO browser_network
    (started,match_id,seat,humans,reported_at,${metrics.join(",")})
    VALUES (?,?,?,?,${clock},${metrics.map(() => "?").join(",")})
    ON CONFLICT(started,match_id,seat) DO UPDATE SET reported_at=excluded.reported_at,
    ${metrics.map(k => k+"=excluded."+k).join(",")}
    WHERE excluded.revision > browser_network.revision`)
    .bind(owner.started, owner.id, owner.seat, owner.humans, ...metrics.map(k => values[k]));
  if (values.revision === 1) {
    const prune = db.prepare("DELETE FROM browser_network WHERE rowid IN (SELECT rowid FROM browser_network WHERE started<? ORDER BY started LIMIT 100)")
      .bind(Date.now() - 14 * 24 * hour);
    await db.batch([write, prune]);
  } else await write.run();
  return reply({ ok:true });
}

async function checkpoint(db: D1Database, code: string, token: string, data: Data) {
  const { tick, digest } = data;
  if (typeof tick !== "number" || !Number.isSafeInteger(tick) || tick <= 0 || tick % 150 ||
      typeof digest !== "string" || !/^[a-f0-9]{8}$/.test(digest)) throw new Issue("Invalid game check.");
  const insert = db.prepare(`INSERT INTO browser_checks (code,tick,seat,digest)
    SELECT r.code, ?, CAST(m.key AS INTEGER), ?
    FROM rooms r, json_each(r.lobby, '$.members') m
    WHERE r.code=? AND r.expires>${clock} AND r.started IS NOT NULL
      AND ?*100<=${clock}-r.started+100 AND json_extract(m.value,'$.token')=?
    ON CONFLICT(code,tick,seat) DO UPDATE SET digest=excluded.digest WHERE digest<>excluded.digest`)
    .bind(tick, digest, code, tick, token);
  const check = db.prepare(`SELECT COUNT(*) AS peers, COUNT(DISTINCT c.digest) AS variants
    FROM browser_checks c JOIN rooms r ON c.code=r.code
    WHERE c.code=? AND c.tick=? AND r.expires>${clock} AND EXISTS (
      SELECT 1 FROM json_each(r.lobby, '$.members') WHERE json_extract(value,'$.token')=?)`)
    .bind(code, tick, token);
  const [, result] = await db.batch<{ peers:number; variants:number }>([insert, check]);
  const { peers, variants } = result.results[0];
  if (!peers) throw new Issue("Unable to confirm this checkpoint.", 409);
  return reply({tick, peers, mismatch:variants > 1});
}

export type BrowserClock = {
  room:string; ms:number; lead:number; seq:number; signal?:number; changed:boolean;
};
type ClockObserver = (clock: BrowserClock) => void;
async function sync(db: D1Database, code: string, token: string, data: Data, transport: Transport, onClock?:ClockObserver, readMail=false): Promise<Response> {
  const browser = transport === "browser";
  const lead = transport === "lan" || transport === "browser" ? 1 : 3;
  if (typeof data.since !== "number" || !Number.isSafeInteger(data.since) || data.since < 0) {
    throw new Issue("Invalid replay position.");
  }
  const statements = [];
  const seat = "(SELECT CAST(key AS INTEGER) FROM json_each(r.lobby, '$.members') WHERE json_extract(value,'$.token') = ? LIMIT 1)";
  if (data.commands !== undefined) {
    if (!validUUID(data.nonce) || !Array.isArray(data.commands) || !data.commands.length ||
        data.commands.length > 8 || !data.commands.every(validCommand)) throw new Issue("Invalid order.");
    // Only the host sets the lead. Both clients and the event clock must
    // use the same horizon, even if a command is retried after a timeout.
    statements.push(db.prepare(`INSERT INTO actions (code,seat,nonce,tick,body${browser ? ",accepted_ms" : ""})
      SELECT r.code, ${seat}, ?,
        MAX(0, CAST((${clock}-r.started)/100 AS INTEGER) + ?,
          COALESCE((SELECT tick FROM actions a WHERE a.code=r.code ORDER BY a.seq DESC LIMIT 1),0)), ?${browser ? ", "+clock+"-r.started" : ""}
      FROM rooms r WHERE r.code=? AND r.started IS NOT NULL AND r.expires>${clock} AND ${seat} IS NOT NULL
      ON CONFLICT(code,seat,nonce) DO NOTHING`)
      .bind(token, data.nonce, lead, JSON.stringify(data.commands), code, token));
  }
  // One SQL snapshot carries both the input stream and its time horizon.
  // A disconnected browser can never run beyond the last confirmed tick.
  const local = transport === "lan" && pendingSignals(db, code, data.signalAfter);
  const remote = hosted(transport) && data.signalAfter !== undefined;
  // Most browser pushes carry no chat. Probe the (code,seq) index in the
  // command read instead of joining the mailbox to the roster every time.
  // A hit reruns a read-only sync with the full atomic visibility checks.
  const probe = browser && remote && data.commands === undefined && !readMail;
  if (remote && !probe) statements.push(inbox(db, code, data.signalAfter));
  const mailFlag = probe ? ", EXISTS(SELECT 1 FROM desktop_signals WHERE code=? AND seq>? AND sent>? LIMIT 1) AS has_mail" : "";
  const args = probe ? [code, cursor(data.signalAfter), Date.now()-lifetime] : [];
  statements.push(db.prepare(`SELECT ${clock}-r.started AS ms, a.seq, a.tick, a.seat, a.body${local ? ", r.lobby" : ""}${browser ? ", a.nonce, a.accepted_ms, r.started" : ""}${mailFlag}
    FROM rooms r LEFT JOIN actions a ON a.code=r.code AND a.seq>?
    WHERE r.code=? AND r.started IS NOT NULL AND r.expires>${clock} AND ${seat} IS NOT NULL
    ORDER BY a.seq LIMIT ${page}`).bind(...args, data.since, code, token));
  const sets = await db.batch<{ ms: number; seq: number | null; tick: number; seat: number; body: string; lobby:string } | Mail>(statements);
  const rows = sets[sets.length - 1].results as { ms: number; seq: number | null; tick: number; seat: number; body: string; lobby:string; nonce?:string; accepted_ms?:number|null; started:number; has_mail?:number }[];
  if (!rows.length) throw new Issue(expired, 410);
  if (probe && rows[0].has_mail) return sync(db, code, token, data, transport, onClock, true);
  const mail = remote && !probe ? sets[sets.length - 2].results as Mail[] : [];
  const queue = local || desktopQueue(mail);
  const lobby: Lobby | undefined = queue ? JSON.parse(local ? rows[0].lobby : mail[0].lobby) : undefined;
  const messages = queue && lobby ? visibleSignals(queue, lobby, lobby.members.findIndex(m => m.token === token), data.signalAfter) : undefined;
  const frame = {
    ...messages,
    ms: rows[0].ms, lead,
    // The next push can start at an event the tab hasn't received yet.
    // A client must reject that frame's clock until the gap is replayed.
    ...(transport === "browser" ? {after:data.since, signalBase:data.signalAfter} : {}),
    more: rows.length === page,
    events: rows.filter(row => row.seq !== null).map(row => ({
      seq: row.seq, tick: row.tick, pid: row.seat, commands: JSON.parse(row.body),
      ...(row.nonce ? {nonce:row.nonce} : {}),
      ...(row.accepted_ms != null ? {acceptedMs:row.accepted_ms} : {}),
    })),
  };
  // A paginated suffix never authorizes a clock advance. The observer
  // receives no action or mailbox content, only the confirmed boundaries.
  if (browser && !frame.more) onClock?.({
    room:code+":"+rows[0].started, ms:frame.ms, lead, seq:frame.events.at(-1)?.seq??data.since,
    signal:remote ? messages?.signalCursor??cursor(data.signalAfter) : undefined,
    changed:frame.events.length>0 || !!messages,
  });
  return reply(frame);
}

async function create(db: D1Database, token: string, data: Data, desktop: boolean) {
  if (typeof data.map !== "string" || !maps.includes(data.map)) throw new Issue("Choose a battlefield.");
  if (typeof data.difficulty !== "string" || !levels.includes(data.difficulty)) throw new Issue("Choose a difficulty.");
  if (typeof data.bots !== "number" || !Number.isInteger(data.bots) || data.bots < 0 || data.bots > 5) throw new Issue("Choose up to five bots.");
  const format = data.format === undefined ? "ffa" : data.format;
  if (typeof format !== "string" || !Object.hasOwn(formats, format)) throw new Issue("Choose a match type.");
  if (format === "coop" && data.bots < 1) throw new Issue("Choose at least one computer to play against.");
  if(data.objectives !== undefined && typeof data.objectives !== "boolean")throw new Issue("Choose victory rules.");
  // With more clans than seats, a fixed order would never field Davis as
  // a bot. Rotate once at creation and keep this order across reconnects.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
  const offset = seed % clans.length;
  const pool = clans.slice(offset).concat(clans.slice(0, offset));
  const lobby: Lobby = {
    landmarks: true, objectives: data.objectives === true, format: format as Format, members: [member(data, token)], bots: data.bots, pool, map: data.map, difficulty: data.difficulty, seed, rules: ruleset(data),
  };
  lobby.members[0].team = chooseSide(lobby, [], data.team);
  // Expired rooms are inaccessible immediately. Reclaim a small number
  // on new room creation, including the associated commands by cascade.
  await db.prepare("DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<? ORDER BY expires LIMIT 4)")
    .bind(Date.now()).run();
  if (desktop) await pruneMail(db, Date.now()).run();
  for (let i = 0; i < 5; i++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => alphabet[b % alphabet.length]).join("");
    const result = await db.prepare("INSERT OR IGNORE INTO rooms(code,expires,lobby) VALUES(?,?,?)")
      .bind(code, Date.now() + hour, JSON.stringify(lobby)).run();
    if (result.meta.changes) return reply(info(code, lobby, 0, false));
  }
  throw new Issue("Please try creating a room again.", 409);
}

async function lobbyRequest(db: D1Database, token: string, code: string, data: Data, transport: Transport) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const read = db.prepare("SELECT code, revision, started, lobby FROM rooms WHERE code=? AND expires>?")
      .bind(code, Date.now());
    const remote = hosted(transport) && data.signalAfter !== undefined && (data.op === "join" || data.op === "lobby");
    const batch = remote ? await db.batch<Room | Mail>([read, inbox(db, code, data.signalAfter)]) : undefined;
    const row = batch ? batch[0].results[0] as Room | undefined : await read.first<Room>();
    if (!row) throw new Issue(data.op === "join" ? "Room not found. Check the code." : expired, 404);
    const lobby: Lobby = JSON.parse(row.lobby);
    let pid = lobby.members.findIndex(m => m.token === token);
    let started = row.started;
    if (data.op === "join" && pid === -1) {
      if (started !== null) throw new Issue("This match is already underway.", 409);
      const limit = humanLimit(lobby);
      if (lobby.members.length >= limit) {
        throw new Issue("All " + (limit === 4 ? "four" : limit === 5 ? "five" : "six") + " seats are taken.", 409);
      }
      // Another version of the game would lay out the battlefield differently
      // and fall out of step. Ask whoever is behind to update.
      const rules = lobby.rules ?? 0;
      if (rules < ruleset(data)) {
        throw new Issue("The host has an older copy of the game. Ask them to update and create a new room.", 409);
      }
      if (rules > ruleset(data) || (lobby.format === "coop" && data.coop !== true)) {
        throw new Issue(transport === "desktop" ? "Update Age of Mook for Windows to join this room." : "Refresh the game, then join this room again.", 426);
      }
      const guest = member(data, token, lobby.members);
      if (!(lobby.pool ?? originalClans).includes(guest.faction)) {
        throw new Issue("This room predates that clan. Choose another clan or ask the host to create a new room.", 409);
      }
      guest.team = chooseSide(lobby, lobby.members, data.team);
      pid = lobby.members.push(guest) - 1;
    } else if (pid === -1) {
      throw new Issue(missing, 403);
    } else if (data.op === "join" || data.op === "lobby") {
      // Coming back with a newer copy would replay the match by other rules.
      if (data.rules !== undefined && ruleset(data) !== (lobby.rules ?? 0)) {
        throw new Issue("The game was updated after this room opened. Create a new room to play on.", 410);
      }
      const queue = batch ? desktopQueue(batch[1].results as Mail[]) :
        transport === "lan" && pendingSignals(db, code, data.signalAfter);
      const room = info(code, lobby, pid, started !== null);
      if (!queue) return reply(room);
      // A tab rejoining a running game starts at the live edge. The command
      // replay can span hours but old chats and sounds should never replay.
      if (data.signalAfter === "latest") return reply({ ...room, signalCursor:queue[queue.length - 1].seq });
      return reply({ ...room, ...visibleSignals(queue, lobby, pid, data.signalAfter) });
    } else if (data.op === "start" && pid === 0 && started !== null) {
      return reply(info(code, lobby, pid, true));
    } else if (started !== null) {
      throw new Issue("This match is already underway.", 409);
    } else if (data.op === "color") {
      const self = lobby.members[pid];
      if (data.ref !== undefined && data.ref !== self.ref) throw new Issue("Choose your own army color.", 403);
      self.color = chooseColor(data.color, lobby.members, self);
    } else if (data.op === "clan") {
      const self = lobby.members[pid];
      if (data.ref !== undefined && data.ref !== self.ref) throw new Issue("Choose your own clan.", 403);
      if (typeof data.faction !== "string" || !(lobby.pool ?? originalClans).includes(data.faction)) {
        throw new Issue("Choose an available clan.");
      }
      if (self.faction !== data.faction) {
        self.faction = data.faction;
        delete self.color;
      }
    } else if (data.op === "team") {
      changeSide(lobby, pid, data);
    } else if (data.op === "leave") {
      if (pid === 0) {
        const result = await db.prepare("DELETE FROM rooms WHERE code=? AND revision=?").bind(code, row.revision).run();
        if (result.meta.changes) return reply({ ok: true });
        continue;
      }
      lobby.members.splice(pid, 1);
    } else {
      if (pid !== 0) throw new Issue("Only the host can do that.", 403);
      if (data.op === "start") {
        if (!teams(lobby).length && lobby.members.length + lobby.bots < 2) throw new Issue("Invite a friend before starting.", 409);
        started = Date.now() + 1000;
      } else if (data.op === "kick") {
        const target = lobby.members.findIndex(m => m.ref === data.ref);
        if (target < 1) throw new Issue("That seat is unavailable.", 409);
        lobby.members.splice(target, 1);
      } else if (data.op === "computers") {
        changeComputers(lobby, data);
      } else throw new Issue("Unknown room action.");
    }
    const result = await db.prepare(`UPDATE rooms SET revision=revision+1, lobby=?, started=?, expires=?
      WHERE code=? AND revision=?`).bind(JSON.stringify(lobby), started, started !== null ? started + 3 * hour : Date.now() + hour, code, row.revision).run();
    if (result.meta.changes) return reply(data.op === "leave" ? { ok: true } : info(code, lobby, pid, started !== null));
  }
  throw new Issue("The lobby changed. Please try again.", 409);
}

export async function relay(db: D1Database | undefined, request: Request, transport: Transport = "internet", onClock?:ClockObserver) {
  try {
    if (!db) throw new Issue("Online rooms are unavailable.", 503);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Issue("Expected JSON.");
    if (Number(request.headers.get("content-length")) > 16384) throw new Issue("Request too large.", 413);
    const text = await request.text();
    if (text.length > 16384) throw new Issue("Request too large.", 413);
    const data: unknown = JSON.parse(text);
    if (transport === "desktop" && (!validObject(data) || data.protocol !== 1)) {
      throw new Issue("Update Age of Mook for Windows to the latest version, then try again.", 426);
    }
    if (transport === "browser" && (!validObject(data) || data.protocol !== 2)) {
      throw new Issue("Refresh the game to update your browser edition.", 426);
    }
    if (!validObject(data) || !validUUID(data.token)) throw new Issue("Invalid player session.");
    if (data.op === "create") return await create(db, data.token, data, hosted(transport));
    if (typeof data.code !== "string" || !/^[A-Z0-9]{6}$/.test(data.code)) throw new Issue("Enter the six-character room code.");
    if (data.op === "sync") return await sync(db, data.code, data.token, data, transport, onClock);
    if ((data.op === "performance" || data.op === "reports") && transport === "browser")
      return await performanceReport(db, data.code, data.token, data);
    if (data.op === "check" && transport === "browser") return await checkpoint(db, data.code, data.token, data);
    if (data.op === "signal" && transport !== "internet") return await sendSignal(db, data.code, data.token, data, hosted(transport));
    return await lobbyRequest(db, data.token, data.code, data, transport);
  } catch (e) {
    if (e instanceof Issue) return reply({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return reply({ error: "Invalid room request." }, 400);
    return reply({ error: "The game server couldn't reach the room. Please try again." }, 503);
  }
}
