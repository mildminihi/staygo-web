// Localhost-only stand-in for live-room.js: the same API, with the "database" kept in localStorage
// and changes broadcast to other tabs, so a host tab and several player tabs can be tried on one
// machine without Firebase. Security rules are NOT enforced here. Load it with ?mock=1 on localhost.
export { normalizeCode, qrSvg, $, esc, toast, beep, sfx, copyText } from "/assets/js/live-room.js";

const DB_KEY = "staygo-mock-db";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const chan = new BroadcastChannel("staygo-mock-db");
const listeners = new Set();

function myUid() {
  let id = sessionStorage.getItem("staygo-mock-uid");
  if (!id) sessionStorage.setItem("staygo-mock-uid", (id = "u" + Math.random().toString(36).slice(2, 10)));
  return id;
}
const load = () => JSON.parse(localStorage.getItem(DB_KEY) || "{}");
const parts = (p) => String(p || "").split("/").filter(Boolean);
function get(tree, path) {
  let n = tree;
  for (const k of parts(path)) n = n == null ? undefined : n[k];
  return n === undefined ? null : JSON.parse(JSON.stringify(n));
}
function clean(v) {
  if (v === null || v === undefined) return undefined;
  if (typeof v !== "object") return v;
  const out = Array.isArray(v) ? {} : {};
  for (const [k, x] of Object.entries(v)) {
    const c = clean(x);
    if (c !== undefined) out[k] = c;
  }
  return Object.keys(out).length ? out : undefined;
}
function set(tree, path, val) {
  const ks = parts(path);
  if (!ks.length) return clean(val) || {};
  let n = tree;
  const stack = [];
  for (const k of ks.slice(0, -1)) {
    if (typeof n[k] !== "object" || n[k] === null) n[k] = {};
    stack.push([n, k]);
    n = n[k];
  }
  const last = ks[ks.length - 1];
  const c = clean(val === "__ts__" ? Date.now() : val);
  if (c === undefined) delete n[last];
  else n[last] = c;
  for (let i = stack.length - 1; i >= 0; i--) {
    const [p, k] = stack[i];
    if (p[k] && typeof p[k] === "object" && !Object.keys(p[k]).length) delete p[k];
  }
  return tree;
}
// firebase arrays come back as arrays when the keys are 0..n-1
function arrays(v) {
  if (!v || typeof v !== "object") return v;
  const ks = Object.keys(v);
  const isArr = ks.length && ks.every((k, i) => k === String(i));
  const out = isArr ? [] : {};
  for (const k of ks) out[k] = arrays(v[k]);
  return out;
}
const stamp = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && x.__ts ? Date.now() : x)));
function save(tree) {
  localStorage.setItem(DB_KEY, JSON.stringify(tree));
  chan.postMessage(1);
  fire();
}
function fire() {
  const tree = load();
  for (const l of listeners) l(tree);
}
chan.onmessage = fire;
addEventListener("storage", (e) => e.key === DB_KEY && fire());
setInterval(fire, 1000); // background tabs can miss a message

export async function connect() {
  return { uid: myUid() };
}
export const uid = () => myUid();
export const now = () => Date.now();
export const serverTime = () => ({ __ts: 1 });
export const read = async (path) => arrays(get(load(), path));
export const write = async (path, value) => save(set(load(), path, stamp(value)));
export const remove = async (path) => save(set(load(), path, null));
export async function patch(path, obj) {
  let tree = load();
  for (const [k, v] of Object.entries(obj)) tree = set(tree, `${path}/${k}`, stamp(v));
  save(tree);
}
export function watch(path, cb) {
  let last;
  const l = (tree) => {
    const v = get(tree, path);
    const s = JSON.stringify(v);
    if (s === last) return;
    last = s;
    cb(arrays(v));
  };
  listeners.add(l);
  setTimeout(() => l(load()));
  return () => listeners.delete(l);
}
export const watchRoom = (code, cb) => watch(`live/${code}`, cb);

export async function createRoom(kind, extra = {}) {
  let code = "";
  for (let k = 0; k < 4; k++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  await write(`live/${code}/meta`, { hostUid: myUid(), kind, createdAt: Date.now(), ...extra });
  await write(`live/${code}/state`, { round: 1, locked: false });
  saveSession(kind, { code, role: "host" });
  return code;
}
export const roomMeta = (code) => read(`live/${code}/meta`);
export async function joinRoom(kind, code, name) {
  const meta = await roomMeta(code);
  if (!meta || meta.kind !== kind) throw new Error("ไม่พบห้องนี้ ตรวจรหัสอีกครั้ง");
  const prev = await read(`live/${code}/players/${myUid()}`);
  await write(`live/${code}/players/${myUid()}`, { ...(prev || {}), name: name.slice(0, 24), joinedAt: prev?.joinedAt || Date.now(), online: true });
  saveSession(kind, { code, role: "player", name });
  return meta;
}
export function leaveRoom(kind, code) {
  clearSession(kind);
  if (code) write(`live/${code}/players/${myUid()}/online`, false);
}

// sessions are per tab here, so one browser can be the host and several players at once
const SK = (kind) => `staygo-live-${kind}`;
export const saveSession = (kind, s) => sessionStorage.setItem(SK(kind), JSON.stringify(s));
export const loadSession = (kind) => JSON.parse(sessionStorage.getItem(SK(kind)) || "null");
export const clearSession = (kind) => sessionStorage.removeItem(SK(kind));
export const joinUrl = (code) => `${location.origin}${location.pathname}?join=${code}&mock=1`;
