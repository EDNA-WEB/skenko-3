// SKENKO Calendar – udalosti, opakovanie, pripomienky, sviatky a meniny (všetko iba v telefóne)
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import * as Notifications from 'expo-notifications';
import { newId } from './store';
import { MENINY } from './meniny';
import { MENINY_CZ } from './meniny_cz';
import { MENINY_PL } from './meniny_pl';
import { LANG, LOCALE, tr } from './i18n';

/** Krajina pre sviatky a meniny – podľa jazyka appky. */
const COUNTRY: 'sk' | 'cz' | 'pl' = LANG === 'cs' ? 'cz' : LANG === 'pl' ? 'pl' : 'sk';
const NAMES = COUNTRY === 'cz' ? MENINY_CZ : COUNTRY === 'pl' ? MENINY_PL : MENINY;

export type Repeat = 'none' | 'day' | 'week' | 'month' | 'year';
export type CalEvent = {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay?: boolean;
  color: string;
  repeat: Repeat;
  /** minúty pred začiatkom (pri celodennej udalosti od 9:00 v daný deň) */
  remind: number[];
  place?: string;
  noteId?: string;
  desc?: string;
  created: number;
  updated: number;
};
/** Jeden výskyt udalosti v kalendári (aj opakovanej, aj z kalendára telefónu). */
export type Occ = { key: string; ev: CalEvent; start: number; end: number; ext?: boolean };

export const COLORS = ['#0E9AA7', '#2F6FE4', '#1D8A4C', '#EE7A1B', '#E5383B', '#7B4FE0', '#141414'];

const root = new Directory(Paths.document, 'skenko-cal');
const file = new File(root, 'events.json');
const prefsFile = new File(root, 'prefs.json');
let events: CalEvent[] = [];
export type CalPrefs = { phone: boolean; phoneCals?: string[]; view: 'month' | 'week' | 'day' | 'list' };
let prefs: CalPrefs = { phone: false, view: 'month' };
const ls = new Set<() => void>();
let ver = 0;
const emit = () => {
  ver++;
  ls.forEach((l) => l());
};

function ensure() {
  if (!root.exists) root.create({ intermediates: true });
}
export async function loadCalendar() {
  try {
    ensure();
    if (file.exists) events = JSON.parse(await file.text());
    if (prefsFile.exists) prefs = { ...prefs, ...JSON.parse(await prefsFile.text()) };
  } catch {
    events = [];
  }
  emit();
  rescheduleAll().catch(() => {});
}
function persist() {
  try {
    ensure();
    if (!file.exists) file.create();
    file.write(JSON.stringify(events));
  } catch {}
  emit();
}
export function getPrefs() {
  return prefs;
}
export function setPrefs(p: Partial<CalPrefs>) {
  prefs = { ...prefs, ...p };
  try {
    ensure();
    if (!prefsFile.exists) prefsFile.create();
    prefsFile.write(JSON.stringify(prefs));
  } catch {}
  emit();
}

export const getEvents = () => events;
export const getEvent = (id: string) => events.find((e) => e.id === id);
export function useCalendar() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => ver,
  );
}

export function saveEvent(e: Omit<CalEvent, 'id' | 'created' | 'updated'> & { id?: string }) {
  const now = Date.now();
  let out: CalEvent;
  if (e.id && getEvent(e.id)) {
    out = { ...(getEvent(e.id) as CalEvent), ...e, id: e.id, updated: now };
    events = events.map((x) => (x.id === e.id ? out : x));
  } else {
    out = { ...e, id: newId(), created: now, updated: now } as CalEvent;
    events = [...events, out];
  }
  persist();
  rescheduleAll().catch(() => {});
  return out;
}
export function deleteEvent(id: string) {
  events = events.filter((e) => e.id !== id);
  persist();
  rescheduleAll().catch(() => {});
}
export function deleteAllEvents() {
  events = [];
  try {
    if (root.exists) root.delete();
  } catch {}
  emit();
  rescheduleAll().catch(() => {});
}

// ---------- dátumy ----------
export const DAY = 86400000;
export const dayStart = (t: number | Date) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const addDays = (t: number, n: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime();
};
function addPeriod(t: number, r: Repeat, n: number) {
  const d = new Date(t);
  if (r === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime();
  if (r === 'week') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n, d.getHours(), d.getMinutes()).getTime();
  if (r === 'month') {
    const x = new Date(d.getFullYear(), d.getMonth() + n, 1, d.getHours(), d.getMinutes());
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(d.getDate(), last));
    return x.getTime();
  }
  if (r === 'year') {
    const x = new Date(d.getFullYear() + n, d.getMonth(), 1, d.getHours(), d.getMinutes());
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(d.getDate(), last));
    return x.getTime();
  }
  return t;
}
/** Výskyty udalosti, ktoré zasahujú do intervalu [from, to). */
export function occurrences(e: CalEvent, from: number, to: number): Occ[] {
  const len = Math.max(0, e.end - e.start);
  const out: Occ[] = [];
  const endOf = (st: number) => (e.allDay ? st + len + DAY - 1 : Math.max(st + len, st + 1));
  if (e.repeat === 'none') {
    if (e.start < to && endOf(e.start) > from) out.push({ key: e.id, ev: e, start: e.start, end: e.end });
    return out;
  }
  // rýchly odhad prvého výskytu
  let n = 0;
  if (e.start < from) {
    const per = e.repeat === 'day' ? DAY : e.repeat === 'week' ? 7 * DAY : e.repeat === 'month' ? 28 * DAY : 365 * DAY;
    n = Math.max(0, Math.floor((from - e.start - len) / per) - 2);
  }
  for (let i = 0; i < 2000; i++, n++) {
    const s = addPeriod(e.start, e.repeat, n);
    if (s >= to) break;
    if (endOf(s) > from) out.push({ key: `${e.id}@${s}`, ev: e, start: s, end: s + len });
  }
  return out;
}
export function occInRange(from: number, to: number, extra: Occ[] = []) {
  const list = events.flatMap((e) => occurrences(e, from, to));
  return [...list, ...extra.filter((o) => o.start < to && (o.ev.allDay ? o.end + DAY - 1 : Math.max(o.end, o.start + 1)) > from)].sort((a, b) => Number(!a.ev.allDay) - Number(!b.ev.allDay) || a.start - b.start);
}

// ---------- sviatky a meniny ----------
function easter(y: number) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
export type Holiday = { name: string; off: boolean };
const hcache = new Map<number, Map<string, Holiday>>();
/** Štátne sviatky a dni pracovného pokoja (Slovensko, Česko alebo Poľsko podľa jazyka). */
export function holidays(y: number) {
  const hit = hcache.get(y);
  if (hit) return hit;
  const m = new Map<string, Holiday>();
  const put = (mo: number, d: number, name: string, off = true) => m.set(`${mo}-${d}`, { name, off });
  const ea = easter(y);
  const rel = (n: number) => new Date(ea.getFullYear(), ea.getMonth(), ea.getDate() + n);
  const putD = (d: Date, name: string, off = true) => put(d.getMonth() + 1, d.getDate(), name, off);
  if (COUNTRY === 'cz') {
    put(1, 1, 'Den obnovy samostatného českého státu');
    putD(rel(-2), 'Velký pátek');
    putD(rel(0), 'Velikonoční neděle', false);
    putD(rel(1), 'Velikonoční pondělí');
    put(5, 1, 'Svátek práce');
    put(5, 8, 'Den vítězství');
    put(7, 5, 'Den slovanských věrozvěstů Cyrila a Metoděje');
    put(7, 6, 'Den upálení mistra Jana Husa');
    put(9, 28, 'Den české státnosti');
    put(10, 28, 'Den vzniku samostatného československého státu');
    put(11, 17, 'Den boje za svobodu a demokracii');
    put(12, 24, 'Štědrý den');
    put(12, 25, '1. svátek vánoční');
    put(12, 26, '2. svátek vánoční');
  } else if (COUNTRY === 'pl') {
    put(1, 1, 'Nowy Rok');
    put(1, 6, 'Święto Trzech Króli');
    putD(rel(0), 'Wielkanoc');
    putD(rel(1), 'Poniedziałek Wielkanocny');
    put(5, 1, 'Święto Pracy');
    put(5, 3, 'Święto Konstytucji 3 Maja');
    putD(rel(49), 'Zielone Świątki');
    putD(rel(60), 'Boże Ciało');
    put(8, 15, 'Wniebowzięcie Najświętszej Maryi Panny');
    put(11, 1, 'Wszystkich Świętych');
    put(11, 11, 'Narodowe Święto Niepodległości');
    // od roku 2025 je Štedrý deň v Poľsku dňom voľna
    put(12, 24, 'Wigilia Bożego Narodzenia', y >= 2025);
    put(12, 25, 'Boże Narodzenie (pierwszy dzień)');
    put(12, 26, 'Boże Narodzenie (drugi dzień)');
  } else {
    put(1, 1, 'Deň vzniku Slovenskej republiky');
    put(1, 6, 'Zjavenie Pána (Traja králi)');
    putD(rel(-2), 'Veľký piatok');
    putD(rel(0), 'Veľkonočná nedeľa', false);
    putD(rel(1), 'Veľkonočný pondelok');
    put(5, 1, 'Sviatok práce');
    // v roku 2026 bol 8. máj a 15. september výnimočne pracovný deň
    put(5, 8, 'Deň víťazstva nad fašizmom', y !== 2026);
    put(7, 5, 'Sviatok sv. Cyrila a Metoda');
    put(8, 29, 'Výročie SNP');
    // od roku 2025 sú 1. september a 17. november sviatky, ale pracovné dni
    put(9, 1, 'Deň Ústavy SR', y < 2025);
    put(9, 15, 'Sedembolestná Panna Mária', y !== 2026);
    put(11, 1, 'Sviatok všetkých svätých');
    put(11, 17, 'Deň boja za slobodu a demokraciu', y < 2025);
    put(12, 24, 'Štedrý deň');
    put(12, 25, 'Prvý sviatok vianočný');
    put(12, 26, 'Druhý sviatok vianočný');
  }
  hcache.set(y, m);
  return m;
}
export function holidayOf(t: number) {
  const d = new Date(t);
  return holidays(d.getFullYear()).get(`${d.getMonth() + 1}-${d.getDate()}`);
}
export function namesOf(t: number) {
  const d = new Date(t);
  const v = NAMES[d.getMonth()]?.[d.getDate() - 1] ?? '';
  return v.split(', ').slice(0, 3).join(', ');
}
/** Deň, kedy má meno meniny (podľa slovenského kalendára). */
export function namedayOf(name: string): { m: number; d: number } | null {
  const n = name
    .trim()
    .toLocaleLowerCase('sk')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (n.length < 2) return null;
  for (let m = 0; m < 12; m++)
    for (let d = 0; d < 31; d++)
      if (
        NAMES[m][d]
          .split(', ')
          .some((x) => x.toLocaleLowerCase('sk').normalize('NFD').replace(/[\u0300-\u036f]/g, '') === n)
      )
        return { m, d: d + 1 };
  return null;
}

// ---------- formát ----------
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
export const fmtDay = (t: number) => new Date(t).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
export function remindLabel(min: number) {
  if (min === 0) return tr('V čase začiatku');
  if (min < 60) return `${min} ${tr('min vopred')}`;
  if (min < 1440) return `${min / 60} ${tr(min === 60 ? 'hodinu vopred' : min < 300 ? 'hodiny vopred' : 'hodín vopred')}`;
  const d = min / 1440;
  return `${d} ${tr(d === 1 ? 'deň vopred' : d < 5 ? 'dni vopred' : 'dní vopred')}`;
}
export const REPEAT_LABEL: Record<Repeat, string> = { none: 'Nie', day: 'Každý deň', week: 'Každý týždeň', month: 'Každý mesiac', year: 'Každý rok' };

// ---------- pripomienky (lokálne notifikácie) ----------
let channelReady = false;
async function ensureChannel() {
  if (channelReady) return;
  await Notifications.setNotificationChannelAsync('kalendar', {
    name: tr('Kalendár – pripomienky'),
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 250, 200, 250],
    lightColor: '#0E9AA7',
  });
  channelReady = true;
}
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

/** Opýta sa na povolenie notifikácií (Android 13+). */
export async function askNotifyPermission() {
  try {
    await ensureChannel();
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    const r = await Notifications.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

let resched: Promise<void> | null = null;
/** Naplánuje najbližšie pripomienky (max 60, na 60 dní dopredu). */
export function rescheduleAll() {
  const run = async () => {
    try {
      const all = await Notifications.getAllScheduledNotificationsAsync();
      for (const n of all) if ((n.content.data as any)?.skenkoCal) await Notifications.cancelScheduledNotificationAsync(n.identifier);
      if (!events.some((e) => e.remind.length)) return;
      await ensureChannel();
      const perm = await Notifications.getPermissionsAsync();
      if (!perm.granted) return;
      let exact = false;
      try {
        exact = (await Notifications.getExactAlarmPermissionsAsync()).granted;
      } catch {}
      const now = Date.now();
      const items: { at: number; o: Occ; min: number }[] = [];
      for (const e of events) {
        if (!e.remind.length) continue;
        for (const o of occurrences(e, now - 2 * DAY, now + 60 * DAY)) {
          const base = e.allDay ? dayStart(o.start) + 9 * 3600000 : o.start;
          for (const min of e.remind) {
            const at = base - min * 60000;
            if (at > now + 5000) items.push({ at, o, min });
          }
        }
      }
      items.sort((a, b) => a.at - b.at);
      for (const it of items.slice(0, 60)) {
        const e = it.o.ev;
        const when = e.allDay ? new Date(it.o.start).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }) : `${fmtTime(it.o.start)}${e.end > e.start ? ` – ${fmtTime(it.o.end)}` : ''}`;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: e.title || tr('Udalosť'),
            body: [it.min ? `${remindLabel(it.min).replace(` ${tr('vopred')}`, '')} · ${when}` : when, e.place].filter(Boolean).join('\n'),
            data: { skenkoCal: 1, id: e.id, start: it.o.start },
            color: e.color,
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(it.at), channelId: 'kalendar', delivery: exact ? 'alarmClock' : 'bestEffort' } as any,
        });
      }
    } catch {}
  };
  resched = (resched ?? Promise.resolve()).then(run);
  return resched;
}

/** Ťuknutie na pripomienku otvorí udalosť. */
export function onReminderTap(cb: (id: string) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const d = r.notification.request.content.data as any;
    if (d?.skenkoCal && d.id) cb(String(d.id));
  });
  return () => sub.remove();
}

/** Ak telefón nedovolí presný čas, pripomienka môže prísť o pár minút neskôr. */
export async function exactAlarmStatus() {
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}
export async function requestExactAlarm() {
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export function monthTitle(y: number, m: number) {
  const s = new Date(y, m, 1).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
