// 本机持久化：localStorage 存设置，IndexedDB 存相册（照片可能较大，不放 localStorage）。
import { ALBUM_SEED, STORAGE, DEFAULT_CONFIG } from './constants.js';

const memory = new Map();
function lsGet(key, fallback = null) {
  try { const raw = window.localStorage.getItem(key); return raw === null ? fallback : raw; } catch { return memory.has(key) ? memory.get(key) : fallback; }
}
function lsSet(key, value) {
  memory.set(key, value);
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
export function loadConfig() {
  try {
    const raw = lsGet(STORAGE.config);
    if (!raw) return { ...DEFAULT_CONFIG };
    const obj = JSON.parse(raw), out = { ...DEFAULT_CONFIG };
    for (const k of Object.keys(DEFAULT_CONFIG)) if (obj && obj[k] !== undefined && typeof obj[k] === typeof DEFAULT_CONFIG[k]) out[k] = obj[k];
    return out;
  } catch { return { ...DEFAULT_CONFIG }; }
}
export function saveConfig(cfg) { return lsSet(STORAGE.config, JSON.stringify(cfg)); }
export function loadWishes() {
  try { const a = JSON.parse(lsGet(STORAGE.wishes, '[]')); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 20) : []; } catch { return []; }
}
export function saveWishes(arr) { return lsSet(STORAGE.wishes, JSON.stringify(arr.slice(0, 20))); }
export function loadQuality() { return lsGet(STORAGE.quality, ''); }
export function saveQuality(name) { return lsSet(STORAGE.quality, name); }
export function seedAlbum() {
  return ALBUM_SEED.map(([title, date, bg, fg], i) => ({ key: `seed-${i}`, title, date, bg, fg, uri: '' }));
}
export function newKey(prefix = 'p') { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }

let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
    let req;
    try { req = window.indexedDB.open(STORAGE.db, 1); } catch (e) { return reject(e); }
    req.onupgradeneeded = () => { try { if (!req.result.objectStoreNames.contains(STORAGE.store)) req.result.createObjectStore(STORAGE.store); } catch { /* 忽略 */ } };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  return dbPromise;
}
function idb(mode, fn) {
  return openDB().then(db => new Promise((resolve, reject) => {
    let tx;
    try { tx = db.transaction(STORAGE.store, mode); } catch (e) { return reject(e); }
    const store = tx.objectStore(STORAGE.store);
    let result;
    try { const req = fn(store); req.onsuccess = () => { result = req.result; }; req.onerror = () => reject(req.error); } catch (e) { return reject(e); }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  }));
}
/** 相册：优先读 IndexedDB，失败时退回内置 8 张占位卡。 */
export async function loadAlbum() {
  try {
    const saved = await idb('readonly', store => store.get('album'));
    if (Array.isArray(saved) && saved.length) return saved.map(normalizeItem).slice(0, 12);
  } catch { /* 隐私模式 / 无 IndexedDB / 配额问题 → 内存模式 */ }
  return seedAlbum();
}
export async function saveAlbum(arr) {
  const clean = arr.slice(0, 12).map(normalizeItem);
  try { await idb('readwrite', store => store.put(clean, 'album')); return true; } catch { return false; }
}
function normalizeItem(p) {
  return {
    key: String(p.key || newKey()), title: String(p.title || '圣诞快乐').slice(0, 12), date: String(p.date || '12 · 25').slice(0, 12),
    bg: /^#[0-9a-fA-F]{3,8}$/.test(p.bg || '') ? p.bg : '#0d4c40', fg: /^#[0-9a-fA-F]{3,8}$/.test(p.fg || '') ? p.fg : '#9ffbe0',
    uri: typeof p.uri === 'string' ? p.uri : '',
  };
}
