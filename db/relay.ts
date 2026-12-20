// D1 provides a single order and clock for all browsers. A match has no
// privileged host after launch. Closing its creator's tab cannot stop play.
import { PALETTE, colorName, resolveColors } from "../public/game/colors.js";

import { RESEARCH } from "../public/game/paths.js";

const botNames: Record<string, string> = {
  mooks: "Heron", burd: "Burd", mooch: "Mooch", salmon: "Salmon", husky: "Husky", josh: "Josh", davis: "Davis",
};
const clans = Object.keys(botNames);
const originalClans = ["mooks", "burd", "mooch", "salmon", "husky"];
const maps = ["valley", "river", "isles", "campus", "pond", "woods"];
const levels = ["easy", "standard", "hard"];
const hour = 3_600_000;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const expired = "Room closed or expired. Create a new room to play again.";
const missing = "Your seat is no longer in this room.";
const clock = "CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)";
const page = 100;
type Data = Record<string, unknown>;
const formats = { ffa: [], "2v2": [1, 2], "3v3": [1, 2], "2v2v2": [1, 2, 3] };
type Format = keyof typeof formats;
type Human = { name: string; autoName?: boolean; faction: string; token: string; ref: string; team?: number; color?: string };
type Lobby = { format?: Format; objectives?: boolean; members: Human[]; bots: number; pool?: string[]; map: string; difficulty: string; seed: number };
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
function capacity(lobby: Lobby) { return teams(lobby).length * sideSize(lobby) || 6; }
function chooseSide(lobby: Lobby, seats: {team?: number}[], requested?: unknown) {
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
  const remaining = capacity(lobby) - players.length;
  const count = teams(lobby).length ? remaining : Math.min(lobby.bots, remaining);
  // Bot factions are part of the replay. Never substitute a newly introduced
  // clan for a bot already playing in an older room.
  const pool = lobby.pool ?? originalClans;
  const choices = pool.filter(c => !players.some(p => p.faction === c)).concat(pool.filter(c => players.some(p => p.faction === c)));
  for (let i = 0; i < count; i++) {
    const faction = choices[i];
    players.push({ name: "Bot " + botNames[faction], faction, bot: true, color: undefined, ref: "bot" + i, team: chooseSide(lobby, players) });
  }
  const colors = resolveColors(players);
  const roster = players.map((p, i) => ({ ...p, color: colors[i], manualColor: !!p.color }));
  return { code, objectives: lobby.objectives === true, players: roster, format: lobby.format ?? "ffa", bots: count, map: lobby.map, difficulty: lobby.difficulty,
    seed: lobby.seed, started, pid, host: pid === 0 };
}

// A client may submit intentions, never another seat number, a game tick,
// or edits to the running game. The simulation checks ownership and cost.
const queueable = new Set(["target", "move", "attackMove", "patrol", "hold", "build"]);
function validCommand(c: unknown) {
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
    case "cancel": return id(c.id);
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
        "lumber", "mine", "school", "farm", "gate", "palisade", "wall", "stonegate", "castle", "blacksmith", "university", "monument"
      ].includes(c.type);
    }
    case "train":
      if (!id(c.id) || typeof c.type !== "string") return false;
      if (["age", "age3", "age4"].includes(c.type)) return c.branch === undefined || c.branch === 0 || c.branch === 1;
      return c.branch === undefined && (Object.hasOwn(RESEARCH,c.type) ||
        ["worker", "scout", "spear", "archer", "rider", "siege", "monk", "trader", "tools", "guard", "crossbow", "ram", "behemoth"].includes(c.type));
    default: return false;
  }
}

async function sync(db: D1Database, code: string, token: string, data: Data, lead: 1 | 3) {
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
    statements.push(db.prepare(`INSERT INTO actions (code,seat,nonce,tick,body)
      SELECT r.code, ${seat}, ?,
        MAX(0, CAST((${clock}-r.started)/100 AS INTEGER) + ?,
          COALESCE((SELECT tick FROM actions a WHERE a.code=r.code ORDER BY a.seq DESC LIMIT 1),0)), ?
      FROM rooms r WHERE r.code=? AND r.started IS NOT NULL AND r.expires>${clock} AND ${seat} IS NOT NULL
      ON CONFLICT(code,seat,nonce) DO NOTHING`)
      .bind(token, data.nonce, lead, JSON.stringify(data.commands), code, token));
  }
  // One SQL snapshot carries both the input stream and its time horizon.
  // A disconnected browser can never run beyond the last confirmed tick.
  statements.push(db.prepare(`SELECT ${clock}-r.started AS ms, a.seq, a.tick, a.seat, a.body
    FROM rooms r LEFT JOIN actions a ON a.code=r.code AND a.seq>?
    WHERE r.code=? AND r.started IS NOT NULL AND r.expires>${clock} AND ${seat} IS NOT NULL
    ORDER BY a.seq LIMIT ${page}`).bind(data.since, code, token));
  const sets = await db.batch<{ ms: number; seq: number | null; tick: number; seat: number; body: string }>(statements);
  const rows = sets[sets.length - 1].results;
  if (!rows.length) throw new Issue(expired, 410);
  return reply({
    ms: rows[0].ms, lead,
    more: rows.length === page,
    events: rows.filter(row => row.seq !== null).map(row => ({
      seq: row.seq, tick: row.tick, pid: row.seat, commands: JSON.parse(row.body),
    })),
  });
}

async function create(db: D1Database, token: string, data: Data) {
  if (typeof data.map !== "string" || !maps.includes(data.map)) throw new Issue("Choose a battlefield.");
  if (typeof data.difficulty !== "string" || !levels.includes(data.difficulty)) throw new Issue("Choose a difficulty.");
  if (typeof data.bots !== "number" || !Number.isInteger(data.bots) || data.bots < 0 || data.bots > 5) throw new Issue("Choose up to five bots.");
  const format = data.format === undefined ? "ffa" : data.format;
  if (typeof format !== "string" || !Object.hasOwn(formats, format)) throw new Issue("Choose a match type.");
  if(data.objectives !== undefined && typeof data.objectives !== "boolean")throw new Issue("Choose victory rules.");
  // With more clans than seats, a fixed order would never field Davis as
  // a bot. Rotate once at creation and keep this order across reconnects.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
  const offset = seed % clans.length;
  const pool = clans.slice(offset).concat(clans.slice(0, offset));
  const lobby: Lobby = {
    objectives: data.objectives === true, format: format as Format, members: [member(data, token)], bots: data.bots, pool, map: data.map, difficulty: data.difficulty, seed,
  };
  lobby.members[0].team = chooseSide(lobby, [], data.team);
  // Expired rooms are inaccessible immediately. Reclaim a small number
  // on new room creation, including the associated commands by cascade.
  await db.prepare("DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<? ORDER BY expires LIMIT 4)")
    .bind(Date.now()).run();
  for (let i = 0; i < 5; i++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => alphabet[b % alphabet.length]).join("");
    const result = await db.prepare("INSERT OR IGNORE INTO rooms(code,expires,lobby) VALUES(?,?,?)")
      .bind(code, Date.now() + hour, JSON.stringify(lobby)).run();
    if (result.meta.changes) return reply(info(code, lobby, 0, false));
  }
  throw new Issue("Please try creating a room again.", 409);
}

async function lobbyRequest(db: D1Database, token: string, code: string, data: Data) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await db.prepare("SELECT code, revision, started, lobby FROM rooms WHERE code=? AND expires>?")
      .bind(code, Date.now()).first<Room>();
    if (!row) throw new Issue(data.op === "join" ? "Room not found. Check the code." : expired, 404);
    const lobby: Lobby = JSON.parse(row.lobby);
    let pid = lobby.members.findIndex(m => m.token === token);
    let started = row.started;
    if (data.op === "join" && pid === -1) {
      if (started !== null) throw new Issue("This match is already underway.", 409);
      if (lobby.members.length >= capacity(lobby)) {
        throw new Issue(capacity(lobby) === 4 ? "All four seats are taken." : "All six seats are taken.", 409);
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
      return reply(info(code, lobby, pid, started !== null));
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
      } else throw new Issue("Unknown room action.");
    }
    const result = await db.prepare(`UPDATE rooms SET revision=revision+1, lobby=?, started=?, expires=?
      WHERE code=? AND revision=?`).bind(JSON.stringify(lobby), started, started !== null ? started + 3 * hour : Date.now() + hour, code, row.revision).run();
    if (result.meta.changes) return reply(data.op === "leave" ? { ok: true } : info(code, lobby, pid, started !== null));
  }
  throw new Issue("The lobby changed. Please try again.", 409);
}

export async function relay(db: D1Database | undefined, request: Request, transport: "internet" | "lan" = "internet") {
  try {
    if (!db) throw new Issue("Online rooms are unavailable.", 503);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Issue("Expected JSON.");
    if (Number(request.headers.get("content-length")) > 16384) throw new Issue("Request too large.", 413);
    const text = await request.text();
    if (text.length > 16384) throw new Issue("Request too large.", 413);
    const data: unknown = JSON.parse(text);
    if (!validObject(data) || !validUUID(data.token)) throw new Issue("Invalid player session.");
    if (data.op === "create") return await create(db, data.token, data);
    if (typeof data.code !== "string" || !/^[A-Z0-9]{6}$/.test(data.code)) throw new Issue("Enter the six-character room code.");
    if (data.op === "sync") return await sync(db, data.code, data.token, data, transport === "lan" ? 1 : 3);
    return await lobbyRequest(db, data.token, data.code, data);
  } catch (e) {
    if (e instanceof Issue) return reply({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return reply({ error: "Invalid room request." }, 400);
    return reply({ error: "The game server couldn't reach the room. Please try again." }, 503);
  }
}
