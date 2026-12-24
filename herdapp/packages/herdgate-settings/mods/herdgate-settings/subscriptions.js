// A subscription can be reported by several apps. Keep every file source independent
// until the owner explicitly links it. Never add account percentages together.
import { agentOn, CODEX_QUOTA_NETWORK, AGY_QUOTA_NETWORK, COPILOT_QUOTA_NETWORK, PI_QUOTA_NETWORK, agentOf, QUOTA_AGENTS } from "./usage-agents.js";
import { readSchedule } from "./forecast-schedule.js";
import { project, machine } from "./alias.js";

export const HIDDEN_QUOTAS = "agent-usage.hiddenQuotas";
export const QUOTA_LINKS = "agent-usage.quotaLinks";
export const CODEX_SOURCES = "agent-usage.codexSources";
export const PI_SOURCES = "agent-usage.piSources";
const codexEnabled = shared => shared(CODEX_QUOTA_NETWORK) === true && agentOn(shared, "codex");
const piEnabled = shared => shared(PI_QUOTA_NETWORK) === true && agentOn(shared, "pi");
const sourcesByHost = list => [...(list ?? [])].sort((a, b) =>
  (a.machine ?? "") < (b.machine ?? "") ? -1 : (a.machine ?? "") > (b.machine ?? "") ? 1 : 0);
export function quotaPrefs(shared) {
  const codexOnline = codexEnabled(shared);
  const piOnline = piEnabled(shared);
  return {
    schedule: readSchedule(shared),
    codexOnline,
    // Storage is ordered by recency. Keep the display order stable across polls.
    codexSources: codexOnline ? sourcesByHost(shared(CODEX_SOURCES)) : [],
    piOnline,
    piSources: piOnline ? sourcesByHost(shared(PI_SOURCES)) : [],
    online: shared(AGY_QUOTA_NETWORK) === true,
    copilotOnline: shared(COPILOT_QUOTA_NETWORK) === true,
    hidden: shared(HIDDEN_QUOTAS) ?? {},
    links: shared(QUOTA_LINKS) ?? {},
    masked: shared("names.hidden") === true,
  };
}

// File source slugs are lower case. Keep CLI identities outside that namespace.
const CODEX_CLI = "cli:codex:";
export const isCodexCli = id => id.startsWith(CODEX_CLI);
const PI_HOST = "pi:";
export const quotaId = q => q.source === "CLI" && q.provider === "codex"
  ? CODEX_CLI + (q.key ?? "") + ":" + (q.machine ?? "")
  : q.source === "pi" && q.machine != null
    ? PI_HOST + (q.provider ?? "") + ":" + (q.account ?? "") + ":" + (q.machine ?? "")
    : `q:${q.provider}:${q.source}:${q.account ?? ""}`;
const title = s => s.charAt(0).toUpperCase() + s.slice(1);
const CLI = "cli:copilot:";
export const cliId = q => CLI + (q.machine ?? "");
export const isCli = id => id.startsWith(CLI);
export const hostName = (host, masked) => !host ? "This computer" : masked ? machine(host) : host;

// A CLI reports no account id. A confirmation covers one CLI host and one
// particular native cache. Session-only readings and old links stay separate.
export const copilotTarget = cache => cache?.cacheKey
  ? JSON.stringify(["copilot", cache.cacheMachine ?? null, cache.cacheKey]) : null;

export function subscriptionName(id, masked = false) {
  if (isCodexCli(id)) {
    const host = id.slice(id.indexOf(":", CODEX_CLI.length) + 1);
    return host ? `Codex CLI · ${hostName(host, masked)}` : "Codex CLI";
  }
  if (isCli(id)) {
    const host = id.slice(CLI.length);
    return `Copilot CLI · ${hostName(host, masked)}`;
  }
  if (id.startsWith(PI_HOST)) {
    const rest = id.slice(PI_HOST.length);
    const i = rest.indexOf(":"), j = rest.indexOf(":", i + 1);
    if (i < 0 || j < 0) return "Pi";
    const provider = rest.slice(0, i), account = rest.slice(i + 1, j), host = rest.slice(j + 1);
    const name = agentOf(provider)?.name ?? title(provider);
    return [name, "Pi", host && hostName(host, masked), account && (masked ? project(account) : account)].filter(Boolean).join(" · ");
  }
  if (!id.startsWith("q:")) return agentOf(id)?.name ?? id;
  const [, provider, source, account] = id.split(":");
  const name = agentOf(provider)?.name ?? title(provider);
  return [name, title(source), account && (masked ? project(account) : account)].filter(Boolean).join(" · ");
}

// A link targets the built-in subscription or another independent reading of
// the same provider. A missing destination leaves the source usable on its own.
export function linkTargets(q, quotas, links) {
  // Anonymous checks can be displayed but cannot establish a lasting link.
  if (isCodexCli(quotaId(q)) && !q.key) return [];
  const targets = [];
  const native = agentOf(q.provider)?.window === "week" && q.provider !== "agy";
  if (native) targets.push(q.provider);
  const present = new Set(quotas.filter(r => r.provider === q.provider).map(quotaId));
  for (const other of quotas) {
    const id = quotaId(other);
    if (isCodexCli(id)) continue; // Link from a CLI to a stable file or the built-in row.
    const outgoing = links[id];
    if (other.provider === q.provider && id !== quotaId(q) &&
        !(native && outgoing === q.provider) && !present.has(outgoing)) targets.push(id);
  }
  return targets;
}

// A linked source reports the built-in reading's own account, so the two are one window's
// readings and follow the collector's rules for one (collect.mjs, codexTrail()): resets this
// close are the same window; the reading only rises, so one under the other by fewer than
// RESET_POINTS is noise and the higher stays; a newer one lower by more is held until it is at
// least CONFIRM_MS newer than the higher one, then believed as a reset of the limit.
const JITTER = 3 * 3_600_000;
const RESET_POINTS = 3;
const CONFIRM_MS = 10 * 60_000;
const sameWindow = (a, b) => Math.abs(a.resets - b.resets) <= JITTER;
const pairs = list => (Array.isArray(list) ? list : []);

// The built-in reading (`own`) and a linked one of the same window, each { at, week }, as one
// week: the built-in trail, samples and restarts with the linked reading added to them, so a
// chart still passes through every reading on record. `from` is the row the reading is dated by.
export function joinWeek(own, other) {
  // The built-in row saw a reset after the linked reading: that one is of the limit before it.
  if (pairs(own.week.restarts).some(r => Array.isArray(r) && r[0] > other.at)) return { week: own.week, at: own.at, from: own };
  const [older, newer] = other.at >= own.at ? [own, other] : [other, own];
  const drop = older.week.pct - newer.week.pct;
  const held = drop >= RESET_POINTS && newer.at - older.at < CONFIRM_MS;
  const reset = drop >= RESET_POINTS && !held;
  const from = held ? older : newer;
  const week = {
    // The earlier reset: the chart then starts no later than the built-in trail does, and the
    // join is looked at again when the first of the two readings runs out.
    ...own.week, resets: Math.min(own.week.resets, other.week.resets),
    pct: reset ? newer.week.pct : Math.max(older.week.pct, newer.week.pct),
    trail: [...pairs(own.week.trail), ...(held ? [] : [[older.at, older.week.pct]])],
    restarts: [...pairs(own.week.restarts), ...(reset ? [[newer.at, older.week.pct]] : [])],
    // Readings from before a reset the linked source saw are of the limit before it.
    samples: reset && newer === other ? [] : pairs(own.week.samples),
  };
  return { week, at: from.at, from };
}

// The RPC carries no verified account id. Each host's CLI is its own source.
// Only a user link permits mixing it with the cache, even on the same host.
export function copilotReadings(cache, online, prefs, now) {
  const out = [], linked = [], target = copilotTarget(cache);
  if (prefs?.copilotOnline) for (const q of online ?? []) {
    const id = cliId(q);
    if (target && prefs.links?.[id] === target) linked.push(q);
    else if (!prefs.hidden?.[id]) out.push({ ...q, id, name: subscriptionName(id, prefs.masked), source: "CLI" });
  }
  if (prefs?.hidden?.copilot) return out;
  if (!linked.length) {
    if (cache) out.unshift({ ...cache, id: "copilot", name: "Copilot" });
    return out;
  }
  const sources = [...linked, ...(cache ? [cache] : [])].sort((a, b) => b.at - a.at);
  const live = q => !q.unlimited && q.pct != null && q.resets > now;
  let latest = sources.find(q => q.unlimited || (q.pct != null && q.resets > now))
    ?? sources.find(q => Object.values(q.free ?? {}).some(b => b.resets > now)) ?? sources[0];
  // The month of the cache and of a linked CLI is one window: the cache's trail goes on, with
  // the CLI's reading added to it.
  const cli = cache && live(cache) && latest && live(latest)
    ? linked.filter(q => live(q) && sameWindow(q, cache)).sort((a, b) => b.at - a.at)[0] : null;
  let joined = null;
  if (cli && (latest === cache || sameWindow(latest, cache))) {
    joined = joinWeek({ at: cache.at, week: cache }, { at: cli.at, week: cli });
    latest = joined.from.week;
  }
  const result = { ...latest, id: "copilot", name: "Copilot", source: latest === cache ? "Cache" : "CLI" };
  if (joined) {
    const { pct, resets, trail, restarts, samples } = joined.week;
    Object.assign(result, { pct, resets, trail, restarts, samples });
  }
  if (sources.some(q => q.free)) {
    const free = {};
    for (const kind of ["chat", "completions"]) {
      // A partial response has no authority over a different balance. Prefer
      // exact cache figures to an RPC value rounded down in the same window.
      const options = sources.map(q => q.free?.[kind]).filter(Boolean)
        .sort((a, b) => Number(b.resets > now) - Number(a.resets > now) || b.at - a.at);
      const best = options[0];
      if (!best) continue;
      const old = cache?.free?.[kind];
      const rounded = old?.resets === best.resets && old.entitlement === best.entitlement &&
        Math.floor(old.remaining) === best.remaining && old.remaining !== best.remaining;
      const selected = rounded ? old : best;
      free[kind] = { ...selected, source: selected === old ? "Cache" : "CLI" };
    }
    result.free = free;
  }
  if (cache && latest.resets === cache.resets && latest.entitlement === cache.entitlement) {
    result.tb ??= cache.tb;
  }
  out.unshift(result);
  return out;
}

function freshest(rows, key, now) {
  const at = r => key === "fiveHour" ? r.shortAt ?? r.at : r.at;
  let best;
  for (const r of rows) {
    if (!r[key]) continue;
    const live = r[key].resets > now;
    if (!best || (live !== (best[key].resets > now) ? live : at(r) > at(best))) best = r;
  }
  return best;
}

// Agy can return only one window on a machine. Compare each window with
// its own timestamp, including when merging a previous merged result.
export function mergeAgy(a, b, now) {
  const rows = [a, b].filter(Boolean);
  const week = freshest(rows, "week", now), short = freshest(rows, "fiveHour", now);
  if (!week && !short) return null;
  const shortAt = short?.shortAt ?? short?.at;
  return { ...(week ?? short), at: week?.at ?? shortAt, week: week?.week ?? null,
    fiveHour: short?.fiveHour ?? null, shortAt,
    weekMachine: week?.weekMachine, shortMachine: short?.shortMachine };
}

// Codex may report the same duration in both slots during a reset.
export function codexFiveHour(windows, now) {
  const five = windows.filter(x => x?.pct != null && x.resets &&
    (x.windowMs ?? x.windowMinutes * 60_000) === 300 * 60_000);
  return five.find(x => x.resets > now) ?? five[0];
}

// Both views pass built-in readings keyed by id, before linking. Native Copilot
// keeps its monthly and Free plan representation. Other windows use pct/resets.
export function subscriptionReadings(native, quotas = [], prefs = {}, now = Date.now(), withFallbacks = false) {
  const { hidden = {}, links = {}, masked = false } = prefs;
  const groups = new Map();
  for (const { id } of QUOTA_AGENTS) {
    const r = native[id];
    if (r && (id !== "agy" || prefs.online)) groups.set(id, [r]);
  }
  for (const q of quotas) {
    const key = quotaId(q);
    const dest = links[key];
    const id = dest && linkTargets(q, quotas, links).includes(dest) ? dest : key;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(q);
  }
  const out = [];
  for (const [id, rows] of groups) {
    if (hidden[id] === true) continue;
    const name = subscriptionName(id, masked);
    if (rows.length === 1 && !rows[0].source) {
      out.push({ ...rows[0], id, name });
      continue;
    }
    const label = r => r.source ? title(r.source) : agentOf(id)?.long;
    // The built-in reading and the newest linked one of its window are joined (joinWeek()), once
    // per linked row: the fallbacks below tell a change of window by the week's identity.
    const own = rows[0].source ? null : rows[0];
    const usable = r => r.week?.pct != null && r.week.resets > 0;
    const joins = new Map();
    const join = (long, at) => {
      if (!own || !usable(own) || own.week.resets <= at) return null;
      const other = long !== own ? long
        : freshest(rows.filter(r => r !== own && usable(r) && r.week.resets > at && sameWindow(r.week, own.week)), "week", at);
      if (!other || !usable(other) || !sameWindow(other.week, own.week)) return null;
      if (!joins.has(other)) joins.set(other, joinWeek(own, other));
      return joins.get(other);
    };
    const select = at => {
      const long = freshest(rows, "week", at), month = freshest(rows, "month", at), short = freshest(rows, "fiveHour", at);
      const main = long ?? month ?? short;
      if (!main) return main;
      const joined = long && join(long, at);
      const from = joined?.from ?? long;
      return { source: label(joined?.from ?? main), at: joined?.at ?? main.at, week: joined?.week ?? long?.week, month: month?.month,
        fiveHour: short?.fiveHour, shortAt: short?.shortAt ?? short?.at, shortSource: short && label(short),
        weekFrom: from?.source ? quotaId(from) : id, monthFrom: month?.source ? quotaId(month) : id,
        shortFrom: short?.source ? quotaId(short) : id };
    };
    const selected = select(now);
    if (!selected) continue;
    // Past peaks belong to windows. Linking a new source must not drop earlier
    // weeks from the previous source, nor count the same week twice.
    const earlier = new Map();
    for (const r of rows) for (const w of r.weeks ?? []) {
      if (!earlier.has(w.resets) || earlier.get(w.resets).peak < w.peak) earlier.set(w.resets, w);
    }
    const reading = { id, name, ...selected, weeks: [...earlier.values()] };
    // Prepare alternate choices during collection, never build a chart in render().
    // Only the chosen window expiring can change a choice between collections.
    if (withFallbacks && rows.length > 1) {
      let current = selected, time = now;
      for (;;) {
        time = Math.min(...[current.week?.resets, current.month?.resets, current.fiveHour?.resets].filter(t => t > time));
        if (!Number.isFinite(time)) break;
        const next = select(time);
        if (next.week !== current.week || next.month !== current.month || next.fiveHour !== current.fiveHour) {
          (reading.fallbacks ??= []).push({ time, next });
        }
        current = next;
      }
    }
    out.push(reading);
  }
  return out;
}

// Readings shared by the widget and the settings panel. Keep forecasts and
// chart calculations out of the settings package.
export function pollReadings(claude, codex, now, copilot, agy, quotas, prefs, online) {
  const fiveHours = 300 * 60_000;
  const weekly = (r) => r && { at: r.at, shortAt: r.shortAt, week: r.resets ? r : null, fiveHour: r.fiveHour };
  const shorts = codex?.shorts ?? (codex?.short ? [codex.short] : []);
  const five = codexFiveHour(shorts, now);
  const native = {
    claude: weekly(claude), copilot, agy: weekly(agy),
    codex: codex && { at: codex.week?.at ?? codex.at, week: codex.week, fiveHour: five, shortAt: five?.at ?? codex.at },
  };
  const rows = subscriptionReadings(native, [...quotas, ...(prefs?.codexSources ?? []), ...(prefs?.piSources ?? [])], prefs, now);
  const x = rows.find(row => row.id === "codex");
  if (x) x.shorts = shorts.filter(s => s.windowMs !== fiveHours);
  if (online.length && prefs?.copilotOnline) {
    const index = rows.findIndex(row => row.id === "copilot");
    const accounts = copilotReadings(copilot, online, prefs, now).map(q => ({ ...q, monthly: true }));
    rows.splice(index < 0 ? rows.length : index, index < 0 ? 0 : 1, ...accounts);
  }
  return rows;
}

// Select the precomputed alternative when a linked source expires between scans.
export function linkedViewAt(view, now) {
  for (const change of view?.fallbacks ?? []) {
    if (change.time > now) break;
    view = change.view;
  }
  return view;
}

// Online permission is independent of visibility. If a collector was started with
// different permissions or links, its answer must not replace the current one.
export function collectionKey(agents, prefs) {
  return JSON.stringify([agents, prefs.online, prefs.copilotOnline, prefs.codexOnline, prefs.piOnline, prefs.links]);
}

export function quotaFlags(agents, prefs) {
  return [
    ...(prefs.codexOnline && agents.includes("codex") ? ["--codex-quota-network"] : []),
    ...(prefs.online && agents.includes("agy") ? ["--agy-quota-network"] : []),
    ...(prefs.copilotOnline && agents.includes("copilot") ? ["--copilot-quota-network"] : []),
    ...(prefs.piOnline && agents.includes("pi") ? ["--pi-quota-network"] : []),
  ];
}

// Keep settings passive. The widget can finish a file scan (including a
// deletion) before the dashboard, and only polls the CLI on this computer.
export const POLL_SOURCES = "agent-usage.pollSources";
export const ONLINE_CHECKS = "agent-usage.onlineChecks";
export function settingsSources(shared) {
  const limits = { ...shared("agent-usage.limits") };
  const poll = shared(POLL_SOURCES);
  if (!poll) return limits;
  if (poll.quotasAt > (limits.quotasAt ?? limits.at ?? 0)) {
    limits.quotasAt = poll.quotasAt;
    limits.quotas = poll.quotas;
  }
  const scanAt = limits.scanAt ?? limits.at ?? 0;
  if (poll.cacheAt > (limits.cacheAt ?? scanAt)) {
    // A changed or removed local cache supersedes that cache even if the
    // new login has an older reading. A remote or session reading competes by age.
    const native = limits.copilot;
    if ((native?.cacheKey && !native.cacheMachine) || poll.copilot?.at > (native?.at ?? 0)) {
      limits.copilot = poll.copilot;
    }
  }
  // A slow collector can read last even when its scan started first.
  // A failed attempt has no reading, so only then use its start time.
  const local = limits.online?.find(q => q.machine == null);
  if ((poll.cli?.at ?? poll.onlineAt) > (local?.at ?? scanAt)) {
    const remote = (limits.online ?? []).filter(q => q.machine != null);
    limits.online = poll.cli ? [poll.cli, ...remote] : remote;
  }
  return limits;
}

// Both the sidebar and the dashboard may be checking this host. Publish only
// the current attempt. A failed check is not a new observation, and a change
// of login must never inherit either window (or the links) of the old one.
export function beginCodexCheck(shared, setShared, machine = null) {
  const finish = beginCheck(shared, setShared, "codex", machine);
  return limits => {
    const q = limits?.codexOnline;
    if (!codexEnabled(shared) || !finish(q)) return;
    const all = shared(CODEX_SOURCES) ?? [];
    const others = all.filter(r => r.machine !== machine);
    const old = all.find(r => r.machine === machine);
    if (!q) {
      if (old && (limits?.codexSignedOut || (limits?.codexAccountKey !== undefined && limits.codexAccountKey !== old.key))) {
        setShared(CODEX_SOURCES, others);
      }
      return;
    }
    const next = { ...q, machine };
    if (q.key && old?.key === q.key) {
      if (!q.week && old.week) {
        next.week = old.week;
        next.shortAt = q.at;
        next.at = old.at;
      }
      if (!q.fiveHour && old.fiveHour) {
        next.fiveHour = old.fiveHour;
        next.shortAt = old.shortAt ?? old.at;
      }
    }
    setShared(CODEX_SOURCES, [next, ...others].slice(0, 64));
  };
}

// Pi's online readings come from the z.ai and OpenAI Codex accounts signed in
// to Pi on each machine: { at, readings: [...] }. Publish only quota fields,
// never a token, account id or raw response. Keep the last rows on failure.
export function beginPiCheck(shared, setShared, machine = null) {
  const finish = beginCheck(shared, setShared, "pi", machine);
  const windowOf = (w, hours) => w && Number.isFinite(w.pct) && w.pct >= 0 && w.pct <= 100 &&
    Number.isSafeInteger(w.resets) && w.resets > 0 ? { pct: w.pct, resets: w.resets } : null;
  return result => {
    if (!piEnabled(shared) || !finish(result)) return;
    if (!result) return;
    const all = shared(PI_SOURCES) ?? [];
    const others = all.filter(r => r.machine !== machine);
    const rows = [];
    for (const q of Array.isArray(result.readings) ? result.readings : []) {
      if (!q || typeof q.provider !== "string" || !/^[a-z][a-z0-9-]{0,23}$/.test(q.provider)) continue;
      const at = Number.isSafeInteger(q.at) ? q.at : result.at;
      if (!Number.isSafeInteger(at)) continue;
      const row = { provider: q.provider, source: "pi", at, machine };
      if (typeof q.plan === "string" && q.plan.trim()) row.plan = q.plan.trim().slice(0, 32);
      const five = windowOf(q.fiveHour, 5), week = windowOf(q.week, 168);
      if (five && five.resets > at && five.resets <= at + (5 * 60 + 5) * 60000) row.fiveHour = five;
      if (week && week.resets > at && week.resets <= at + (168 * 60 + 5) * 60000) row.week = week;
      const m = q.month;
      const month = windowOf(m, 32 * 24);
      if (month && Number.isSafeInteger(m.start) && m.start < month.resets && month.resets > at &&
          month.resets <= at + 32 * 24 * 3600000) row.month = { ...month, start: m.start };
      if (row.fiveHour || row.week || row.month) rows.push(row);
    }
    setShared(PI_SOURCES, [...rows, ...others].slice(0, 64));
  };
}

// Status is about the actual attempt, independent of any previous quota the
// widget still displays. Never persist command output or error text. A slower
// collector must not complete a newer check, even in the same millisecond.
export function beginCheck(shared, setShared, id, host = null) {
  const read = () => shared(ONLINE_CHECKS) ?? [];
  const matches = c => c.id === id && c.host === host;
  const previous = read().find(matches);
  const started = Math.max(Date.now(), (previous?.started ?? 0) + 1);
  const entry = { id, host, started, success: previous?.success ?? null };
  setShared(ONLINE_CHECKS, [entry, ...read().filter(c => !matches(c))].slice(0, 64));
  return reading => {
    const list = read();
    const current = list.find(matches);
    if (current?.started !== started) return false;
    const ok = Boolean(reading);
    const done = { ...entry, ok, success: ok ? reading.at ?? started : entry.success };
    setShared(ONLINE_CHECKS, list.map(c => matches(c) ? done : c));
    return true;
  };
}
