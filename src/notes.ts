// SCANKO Notes – rýchle poznámky, zoznamy úloh, fotky a nahrávky (všetko iba v telefóne)
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { newId } from './store';
import { tr } from './i18n';

export type Block =
  | { id: string; t: 'p'; text: string; h?: boolean }
  | { id: string; t: 'task'; text: string; done: boolean }
  | { id: string; t: 'audio'; file: string; dur: number; name: string; lv: number[]; marks?: number[] }
  | { id: string; t: 'img'; file: string; w: number; h: number };

export type LabelKey = 'work' | 'buy' | 'idea' | 'home' | 'red';
export const LABELS: { key: LabelKey; name: string; color: string }[] = [
  { key: 'work', name: 'Práca', color: '#2F6FE4' },
  { key: 'buy', name: 'Nákup', color: '#1D8A4C' },
  { key: 'idea', name: 'Nápady', color: '#EE7A1B' },
  { key: 'home', name: 'Domov', color: '#7B4FE0' },
  { key: 'red', name: 'Dôležité', color: '#E5383B' },
];
export const labelOf = (k?: LabelKey | null) => LABELS.find((l) => l.key === k);

export type Note = {
  id: string;
  title: string;
  blocks: Block[];
  label?: LabelKey | null;
  pinned?: boolean;
  created: number;
  updated: number;
};

const root = new Directory(Paths.document, 'skenko-notes');
const indexFile = new File(root, 'notes.json');
let notes: Note[] = [];
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());

function ensure() {
  if (!root.exists) root.create({ intermediates: true });
}

export async function loadNotes() {
  ensure();
  try {
    if (indexFile.exists) notes = JSON.parse(await indexFile.text());
  } catch {
    notes = [];
  }
  emit();
}

let timer: ReturnType<typeof setTimeout> | null = null;
function persist(now = false) {
  emit();
  if (timer) clearTimeout(timer);
  const write = () => {
    timer = null;
    try {
      ensure();
      if (!indexFile.exists) indexFile.create();
      indexFile.write(JSON.stringify(notes));
    } catch {}
  };
  if (now) write();
  else timer = setTimeout(write, 400);
}
/** Uloží hneď (napr. pri odchode z editora alebo pri prechode aplikácie na pozadie). */
export const flushNotes = () => {
  if (timer) persist(true);
};

export const getNotes = () => notes;
export const getNote = (id: string) => notes.find((n) => n.id === id);

export function useNotes() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => notes,
  );
}

export const bid = () => Math.random().toString(36).slice(2, 10);

export function createNote(p: Partial<Note> = {}): Note {
  const n: Note = { id: newId(), title: '', blocks: [{ id: bid(), t: 'p', text: '' }], label: null, pinned: false, created: Date.now(), updated: Date.now(), ...p };
  notes = [n, ...notes];
  persist(true);
  return n;
}

export function patchNote(id: string, p: Partial<Note>, touch = true) {
  notes = notes.map((n) => (n.id === id ? { ...n, ...p, ...(touch ? { updated: Date.now() } : {}) } : n));
  persist();
}

function mediaOf(n: Note) {
  return n.blocks.flatMap((b) => (b.t === 'audio' || b.t === 'img' ? [b.file] : []));
}

export function deleteNote(id: string) {
  const n = getNote(id);
  if (n) for (const f of mediaOf(n)) deleteMedia(f);
  notes = notes.filter((x) => x.id !== id);
  persist(true);
}

export function duplicateNote(id: string) {
  const n = getNote(id);
  if (!n) return;
  const blocks = n.blocks.map((b) => {
    if (b.t !== 'audio' && b.t !== 'img') return { ...b, id: bid() };
    try {
      const ext = b.file.split('.').pop() || 'bin';
      return { ...b, id: bid(), file: adoptMedia(mediaFile(b.file).uri, ext, false) };
    } catch {
      return { ...b, id: bid() };
    }
  });
  createNote({ title: `${noteTitle(n)} (${tr('kópia')})`, blocks, label: n.label });
}

export function deleteAllNotes() {
  try {
    if (root.exists) root.delete();
  } catch {}
  notes = [];
  persist(true);
}

/** Prázdnu poznámku (bez textu, fotiek a nahrávok) pri odchode zahodíme. */
export function isEmpty(n: Note) {
  return !n.title.trim() && n.blocks.every((b) => (b.t === 'p' || b.t === 'task') && !b.text.trim());
}

export function mediaFile(name: string) {
  return new File(root, name);
}
export function deleteMedia(name: string) {
  try {
    const f = mediaFile(name);
    if (f.exists) f.delete();
  } catch {}
}
/** Presunie súbor (nahrávku, fotku) do priečinka poznámok a vráti jeho meno. */
export function adoptMedia(uri: string, ext: string, move = true): string {
  ensure();
  const name = `${Date.now().toString(36)}${bid()}.${ext}`;
  const src = new File(uri);
  const dst = new File(root, name);
  if (move) src.move(dst);
  else src.copy(dst);
  return name;
}

export function noteText(n: Note) {
  return [n.title, ...n.blocks.map((b) => (b.t === 'p' ? b.text : b.t === 'task' ? `${b.done ? '☑' : '☐'} ${b.text}` : ''))].filter(Boolean).join('\n');
}
export function noteTitle(n: Note) {
  if (n.title.trim()) return n.title.trim();
  const first = n.blocks.find((b) => (b.t === 'p' || b.t === 'task') && b.text.trim()) as { text: string } | undefined;
  if (first) return first.text.trim().split('\n')[0].slice(0, 60);
  if (n.blocks.some((b) => b.t === 'audio')) return tr('Nahrávka');
  if (n.blocks.some((b) => b.t === 'img')) return tr('Fotka');
  return tr('Nová poznámka');
}
export function notePreview(n: Note) {
  const t = n.title.trim();
  const parts = n.blocks.flatMap((b) => (b.t === 'p' || b.t === 'task' ? [b.text.trim()] : [])).filter(Boolean);
  const all = parts.join(' · ').replace(/\s*\n\s*/g, ' ');
  return t ? all : all.slice(noteTitle(n).length).replace(/^[\s·]+/, '');
}
export function noteStats(n: Note) {
  const tasks = n.blocks.filter((b) => b.t === 'task') as { done: boolean }[];
  const audio = n.blocks.filter((b) => b.t === 'audio') as { dur: number }[];
  return {
    done: tasks.filter((t) => t.done).length,
    tasks: tasks.length,
    audio: audio.length,
    audioDur: audio.reduce((s, a) => s + a.dur, 0),
    photos: n.blocks.filter((b) => b.t === 'img').length,
  };
}
export function fmtDur(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** HTML pre SCANKO Text (odseky, nadpisy, úlohy, fotky). */
export async function noteToHtml(n: Note) {
  let html = n.title.trim() ? `<h1>${esc(n.title.trim())}</h1>` : '';
  let tasks: string[] = [];
  const flush = () => {
    if (tasks.length) html += `<ul data-type="taskList">${tasks.join('')}</ul>`;
    tasks = [];
  };
  for (const b of n.blocks) {
    if (b.t === 'task') {
      tasks.push(`<li data-type="taskItem" data-checked="${b.done}"><p>${esc(b.text)}</p></li>`);
      continue;
    }
    flush();
    if (b.t === 'p' && b.text.trim()) html += b.h ? `<h2>${esc(b.text)}</h2>` : b.text.split('\n').map((l) => `<p>${esc(l) || '<br>'}</p>`).join('');
    else if (b.t === 'img') {
      try {
        const f = mediaFile(b.file);
        if (f.exists) html += `<p><img src="data:image/jpeg;base64,${await f.base64()}" width="${Math.min(600, b.w)}"></p>`;
      } catch {}
    } else if (b.t === 'audio') html += `<p><i>🎙 ${esc(b.name)} (${fmtDur(b.dur)})</i></p>`;
  }
  flush();
  return html || '<p></p>';
}

/** Riadky pre SCANKO Sheets – každý odsek alebo úloha je jeden riadok. */
export function noteToCells(n: Note) {
  const cells: Record<string, any> = {};
  const hasTasks = n.blocks.some((b) => b.t === 'task');
  let r = 0;
  cells['0,0'] = { v: noteTitle(n), s: { b: true, fill: '#7B4FE0', color: '#FFFFFF' } };
  if (hasTasks) cells['0,1'] = { v: tr('Hotovo'), s: { b: true, fill: '#7B4FE0', color: '#FFFFFF', ha: 'center' } };
  r = 1;
  for (const b of n.blocks) {
    if (b.t === 'task') {
      cells[`${r},0`] = { v: b.text };
      cells[`${r},1`] = { v: b.done ? '✔' : '', s: { ha: 'center' } };
      r++;
    } else if (b.t === 'p')
      for (const l of b.text.split('\n'))
        if (l.trim()) {
          cells[`${r},0`] = { v: l.trim(), ...(b.h ? { s: { b: true } } : {}) };
          r++;
        }
  }
  return { sheets: [{ name: tr('Poznámka'), cells, colW: { 0: 260, 1: 70 }, freeze: { r: 1, c: 0 } }], active: 0 };
}
