// Udalosti z kalendára v telefóne (napr. Google kalendár) – iba na čítanie, bez prihlasovania do SKENKO.
import * as Cal from 'expo-calendar/legacy';
import { CalEvent, Occ, dayStart, getPrefs } from './calendar';

export type PhoneCal = { id: string; title: string; color: string; account: string };

export async function askPhonePermission() {
  try {
    const r = await Cal.requestCalendarPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}
export async function phoneCalendars(): Promise<PhoneCal[]> {
  try {
    const p = await Cal.getCalendarPermissionsAsync();
    if (!p.granted) return [];
    const cs = await Cal.getCalendarsAsync(Cal.EntityTypes.EVENT);
    return cs.map((c) => ({ id: c.id, title: c.title, color: c.color || '#8A8F98', account: c.source?.name ?? '' }));
  } catch {
    return [];
  }
}

const cache = new Map<string, { at: number; list: Occ[] }>();
/** Výskyty z kalendára telefónu v intervale (krátko sa pamätajú). */
export async function phoneOccurrences(from: number, to: number): Promise<Occ[]> {
  const pr = getPrefs();
  if (!pr.phone) return [];
  const key = `${from}-${to}-${(pr.phoneCals ?? []).join(',')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60000) return hit.list;
  try {
    const cals = await phoneCalendars();
    const ids = (pr.phoneCals?.length ? cals.filter((c) => pr.phoneCals!.includes(c.id)) : cals).map((c) => c.id);
    if (!ids.length) return [];
    const colors = new Map(cals.map((c) => [c.id, c.color]));
    const evs = await Cal.getEventsAsync(ids, new Date(from), new Date(to));
    const list: Occ[] = evs.map((e) => {
      // celodenné udalosti ukladá Android v UTC polnoci
      const loc = (x: string | Date) => {
        const d = new Date(x);
        return e.allDay ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime() : d.getTime();
      };
      const s = loc(e.startDate);
      const en = loc(e.endDate);
      const ev: CalEvent = {
        id: `phone:${e.id}`,
        title: e.title || '',
        start: s,
        end: e.allDay ? dayStart(en - 1) : en,
        allDay: !!e.allDay,
        color: colors.get(e.calendarId) ?? '#8A8F98',
        repeat: 'none',
        remind: [],
        place: e.location || undefined,
        desc: e.notes || undefined,
        created: s,
        updated: s,
      };
      return { key: `phone:${e.id}@${s}`, ev, start: s, end: ev.end, ext: true };
    });
    cache.set(key, { at: Date.now(), list });
    return list;
  } catch {
    return [];
  }
}
export function clearPhoneCache() {
  cache.clear();
}
