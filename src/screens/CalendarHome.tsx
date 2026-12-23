import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Gift, MapPin, Mic, NotebookPen, Plus, Repeat, Smartphone } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { nav } from '../nav';
import { DAY, Occ, addDays, dayStart, fmtTime, getPrefs, holidayOf, holidays, monthTitle, namesOf, occInRange, setPrefs, useCalendar } from '../calendar';
import { phoneOccurrences } from '../phoneCal';
import { LOCALE, tr } from '../i18n';
import { Dictation } from './NoteEditor';
import { setTabsHidden } from '../tabsHidden';
import { parseEvent } from '../voiceEvent';

const M = MODULES.cal;
const RED = '#E5383B';
const WK = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];
type View_ = 'month' | 'week' | 'day' | 'list';

const mondayOf = (t: number) => {
  const d = new Date(dayStart(t));
  const wd = (d.getDay() + 6) % 7;
  return addDays(d.getTime(), -wd);
};
const sameDay = (a: number, b: number) => dayStart(a) === dayStart(b);
/** Výskyt zasahuje do dňa d (začiatok dňa). */
const onDay = (o: Occ, d: number) => o.start < d + DAY && (o.ev.allDay ? o.end + DAY - 1 : Math.max(o.end, o.start + 1)) > d;

export function newEventAt(start?: number, allDay?: boolean) {
  nav.module('cal');
  nav.push({ name: 'calEvent', start, allDay });
}
function openOcc(o: Occ) {
  if (o.ext) {
    const e = o.ev;
    Alert.alert(
      e.title || tr('Udalosť'),
      [e.allDay ? tr('Celý deň') : `${fmtTime(o.start)} – ${fmtTime(o.end)}`, e.place, e.desc, tr('Udalosť z kalendára v telefóne – upravíš ju v appke Kalendár.')].filter(Boolean).join('\n'),
    );
    return;
  }
  nav.push({ name: 'calEvent', id: o.ev.id });
}

function useOccs(from: number, to: number) {
  const v = useCalendar();
  const [ext, setExt] = useState<Occ[]>([]);
  useEffect(() => {
    let dead = false;
    phoneOccurrences(from, to).then((l) => !dead && setExt(l));
    return () => {
      dead = true;
    };
  }, [from, to, v]);
  return useMemo(() => occInRange(from, to, ext), [from, to, v, ext]);
}

// ---------- mesiac ----------
function MonthGrid({ y, m, sel, onSel, occs }: { y: number; m: number; sel: number; onSel: (d: number) => void; occs: Occ[] }) {
  const first = new Date(y, m, 1).getTime();
  const start = mondayOf(first);
  const today = dayStart(Date.now());
  const rows = Math.ceil(((first - start) / DAY + new Date(y, m + 1, 0).getDate()) / 7 - 0.0001);
  return (
    <View>
      <View style={st.wk}>
        {WK.map((d, i) => (
          <T key={d} style={[st.wkT, i >= 5 && { color: RED }]}>
            {d}
          </T>
        ))}
      </View>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(start, r * 7 + i);
            const inM = new Date(d).getMonth() === m;
            const h = holidayOf(d);
            const evs = occs.filter((o) => onDay(o, d));
            const isT = d === today;
            const isSel = d === sel && !isT;
            const red = i >= 5 || h?.off;
            return (
              <Pressable key={i} style={st.cell} onPress={() => onSel(d)} onLongPress={() => newEventAt(d + 8 * 3600000)}>
                <View style={[st.num, isT && { backgroundColor: M.color }, isSel && { backgroundColor: M.soft }]}>
                  <T style={[st.numT, !inM && { color: '#C4C7CE' }, inM && red && { color: RED }, isSel && { color: M.dark, fontFamily: F.xb }, isT && { color: '#fff', fontFamily: F.xb }]}>{new Date(d).getDate()}</T>
                </View>
                <View style={st.dots}>
                  {h && inM ? <View style={[st.dot, { backgroundColor: h.off ? RED : '#F4A3A4', width: 14 }]} /> : null}
                  {evs.slice(0, h ? 2 : 3).map((o, k) => (
                    <View key={k} style={[st.dot, { backgroundColor: o.ev.color, opacity: inM ? 1 : 0.4 }]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function EvRow({ o, day }: { o: Occ; day?: number }) {
  const e = o.ev;
  const multi = !sameDay(o.start, o.end) && !e.allDay;
  return (
    <Pressable onPress={() => openOcc(o)} style={({ pressed }) => [st.ev, pressed && { backgroundColor: C.soft }]}>
      <View style={{ width: 52 }}>
        {e.allDay ? (
          <T style={[st.evFrom, { fontSize: 12.5 }]}>{tr('celý deň')}</T>
        ) : multi && day && !sameDay(o.start, day) ? (
          <T style={[st.evFrom, { fontSize: 12.5 }]}>{tr('pokrač.')}</T>
        ) : (
          <>
            <T style={st.evFrom}>{fmtTime(o.start)}</T>
            {o.end > o.start && <T style={st.evTo}>{fmtTime(o.end)}</T>}
          </>
        )}
      </View>
      <View style={[st.bar, { backgroundColor: e.color }]} />
      <View style={{ flex: 1 }}>
        <T style={st.evT} numberOfLines={1}>
          {e.title || tr('Bez názvu')}
        </T>
        {(e.place || e.remind.length > 0 || e.noteId || e.repeat !== 'none' || o.ext) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 3 }}>
            {!!e.place && (
              <View style={st.mi}>
                <MapPin size={12} color={C.mute} strokeWidth={2.2} />
                <T style={st.mt} numberOfLines={1}>
                  {e.place}
                </T>
              </View>
            )}
            {e.remind.length > 0 && <Bell size={12} color={C.mute} strokeWidth={2.2} />}
            {e.repeat !== 'none' && <Repeat size={12} color={C.mute} strokeWidth={2.2} />}
            {!!e.noteId && <NotebookPen size={12} color={MODULES.notes.color} strokeWidth={2.2} />}
            {o.ext && <Smartphone size={12} color={C.mute} strokeWidth={2.2} />}
          </View>
        )}
      </View>
    </Pressable>
  );
}

function DayHead({ d }: { d: number }) {
  const today = dayStart(Date.now());
  const h = holidayOf(d);
  const names = namesOf(d);
  const tomorrow = namesOf(addDays(d, 1));
  const label =
    d === today
      ? `${tr('Dnes')} · ${new Date(d).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'numeric' })}`
      : d === today + DAY
        ? `${tr('Zajtra')} · ${new Date(d).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'numeric' })}`
        : new Date(d).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  // najbližší sviatok s voľnom do 30 dní
  let next: { days: number; name: string } | null = null;
  if (d === today)
    for (let i = 1; i <= 30; i++) {
      const x = addDays(today, i);
      const hh = holidayOf(x);
      if (hh?.off) {
        next = { days: i, name: hh.name };
        break;
      }
    }
  return (
    <View style={st.dayHead}>
      <View style={{ flex: 1 }}>
        <T style={st.dayT}>{label.charAt(0).toUpperCase() + label.slice(1)}</T>
        {h && <T style={{ color: RED, fontFamily: F.b, fontSize: 13, marginTop: 3 }}>{`${h.name}${h.off ? '' : ` · ${tr('pracovný deň')}`}`}</T>}
        {!!(names || (d === today && tomorrow)) && (
          <T style={st.name}>
            🎂 {names ? <>{tr('Meniny má')} <T style={{ fontFamily: F.b, color: C.ink2, fontSize: 13 }}>{names}</T></> : null}
            {d === today && tomorrow ? `${names ? ' · ' : ''}${tr('zajtra')} ${tomorrow}` : ''}
          </T>
        )}
      </View>
      {next && next.days <= 14 && (
        <View style={st.cnt}>
          <Gift size={15} color="#C99A00" strokeWidth={2.4} />
          <T style={{ fontFamily: F.b, fontSize: 12.5 }}>{next.days === 1 ? `${tr('Zajtra')}: ${tr(next.name)}` : `${next.name} o ${next.days} ${next.days < 5 ? 'dni' : 'dní'}`}</T>
        </View>
      )}
    </View>
  );
}

function DayList({ d, occs }: { d: number; occs: Occ[] }) {
  const list = occs.filter((o) => onDay(o, d));
  if (!list.length)
    return (
      <Pressable onPress={() => newEventAt(d + 8 * 3600000)} style={[st.list, st.empty]}>
        <T style={{ color: C.mute, fontFamily: F.m }}>Žiadne udalosti · ťukni a pridaj</T>
      </Pressable>
    );
  return (
    <View style={st.list}>
      {list.map((o, i) => (
        <View key={o.key} style={i > 0 && { borderTopWidth: 1, borderTopColor: C.line }}>
          <EvRow o={o} day={d} />
        </View>
      ))}
    </View>
  );
}

function Upcoming({ from }: { from: number }) {
  const occs = useOccs(from, from + 45 * DAY);
  const items: { t: number; o?: Occ; hol?: string; off?: boolean }[] = [...occs.filter((o) => o.start >= from).map((o) => ({ t: o.start, o }))];
  for (let i = 0; i < 45; i++) {
    const d = addDays(from, i);
    const h = holidayOf(d);
    if (h) items.push({ t: d - 1, hol: h.name, off: h.off });
  }
  items.sort((a, b) => a.t - b.t);
  const top = items.slice(0, 6);
  if (!top.length) return null;
  return (
    <>
      <T style={st.sec}>Najbližšie</T>
      <View style={st.list}>
        {top.map((it, i) => {
          const dd = new Date(it.hol ? it.t + 1 : it.t);
          const c = it.hol ? RED : it.o!.ev.color;
          const soft = it.hol ? '#FDECEC' : M.soft;
          return (
            <Pressable key={i} onPress={() => it.o && openOcc(it.o)} style={[st.upRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
              <View style={[st.upDate, { backgroundColor: soft }]}>
                <T style={[st.upD, { color: it.hol ? RED : M.dark }]}>{dd.getDate()}</T>
                <T style={[st.upM, { color: it.hol ? RED : M.dark }]}>{dd.toLocaleDateString(LOCALE, { month: 'short' }).replace('.', '').toUpperCase().slice(0, 3)}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T style={[st.evT, it.hol && { color: RED }]} numberOfLines={1}>
                  {it.hol ? tr(it.hol) : it.o!.ev.title || tr('Bez názvu')}
                </T>
                <T style={st.mt} numberOfLines={1}>
                  {it.hol
                    ? [it.off ? tr('Štátny sviatok') : tr('Sviatok · pracovný deň'), namesOf(it.t + 1) ? `${tr('meniny')} ${namesOf(it.t + 1)}` : ''].filter(Boolean).join(' · ')
                    : [
                        dd.toLocaleDateString(LOCALE, { weekday: 'short' }),
                        it.o!.ev.allDay ? tr('celý deň') : `${fmtTime(it.o!.start)}${it.o!.end > it.o!.start ? ` – ${fmtTime(it.o!.end)}` : ''}`,
                        it.o!.ev.place,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </T>
              </View>
              {it.hol ? <Gift size={19} color={RED} strokeWidth={2} /> : it.o!.ev.repeat !== 'none' ? <Repeat size={17} color={C.mute} strokeWidth={2} /> : <View style={[st.cdot, { backgroundColor: c }]} />}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

// ---------- týždeň / deň ----------
const H0 = 0;
const PX = 52;
function Timeline({ days, colW }: { days: number[]; colW: number }) {
  const safeB = useSafeAreaInsets().bottom;
  const occs = useOccs(days[0], days[days.length - 1] + DAY);
  const sc = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    setTimeout(() => sc.current?.scrollTo({ y: 6.5 * PX, animated: false }), 50);
  }, []);
  const now = Date.now();
  const today = dayStart(now);
  const allDay = days.map((d) => ({ d, h: holidayOf(d), list: occs.filter((o) => onDay(o, d) && (o.ev.allDay || !sameDay(o.start, o.end))) }));
  const hasAllDay = allDay.some((x) => x.h || x.list.length);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', paddingLeft: 44, paddingRight: 10, marginTop: 4 }}>
        {days.map((d) => {
          const i = (new Date(d).getDay() + 6) % 7;
          const h = holidayOf(d);
          const isT = d === today;
          return (
            <Pressable key={d} onPress={() => days.length > 1 && (setPrefs({ view: 'day' }), dayRef.set(d))} style={{ width: colW, alignItems: 'center', gap: 2 }}>
              <T style={[st.wkT, (i >= 5 || h?.off) && { color: RED }]}>{days.length > 1 ? WK[i] : new Date(d).toLocaleDateString(LOCALE, { weekday: 'long' })}</T>
              <View style={[st.num, isT && { backgroundColor: M.color }, h?.off && !isT && { backgroundColor: '#FDECEC' }]}>
                <T style={[st.numT, isT && { color: '#fff', fontFamily: F.xb }, (h?.off || i >= 5) && !isT && { color: RED }]}>{new Date(d).getDate()}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      {hasAllDay && (
        <View style={{ flexDirection: 'row', paddingLeft: 44, paddingRight: 10, marginTop: 6 }}>
          <View style={{ position: 'absolute', left: 4, top: 4 }}>
            <T style={{ fontSize: 9.5, color: C.mute, fontFamily: F.b }}>{tr('celý deň')}</T>
          </View>
          {allDay.map(({ d, h, list }) => (
            <View key={d} style={{ width: colW, paddingHorizontal: 1.5, gap: 2 }}>
              {h && (
                <View style={[st.allDay, { backgroundColor: h.off ? RED : '#F4A3A4' }]}>
                  <T style={{ fontSize: 9.5, color: '#fff', fontFamily: F.b }} numberOfLines={1}>
                    {days.length > 1 ? tr(h.name).split(' ')[0] : tr(h.name)}
                  </T>
                </View>
              )}
              {list.map((o) => (
                <Pressable key={o.key} onPress={() => openOcc(o)} style={[st.allDay, { backgroundColor: o.ev.color }]}>
                  <T style={{ fontSize: 9.5, color: '#fff', fontFamily: F.b }} numberOfLines={1}>
                    {o.ev.title}
                  </T>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      )}
      <ScrollView ref={sc} style={{ flex: 1, marginTop: 6 }} contentContainerStyle={{ paddingBottom: 170 + safeB }}>
        <View style={{ height: PX * 24, marginLeft: 44, marginRight: 10 }}>
          {Array.from({ length: 24 }, (_, i) => (
            <View key={i} style={{ position: 'absolute', top: i * PX, left: -44, right: 0, flexDirection: 'row', alignItems: 'flex-start' }}>
              <T style={{ width: 38, textAlign: 'right', fontSize: 10.5, color: C.mute, marginTop: -7, fontFamily: F.sb }}>{i ? `${H0 + i}:00` : ''}</T>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line, marginLeft: 6 }} />
            </View>
          ))}
          {days.map((d, ci) => (
            <Pressable
              key={`c${d}`}
              style={{ position: 'absolute', left: ci * colW, top: 0, width: colW, height: PX * 24 }}
              onPress={(e) => newEventAt(d + Math.floor(e.nativeEvent.locationY / PX) * 3600000)}
            />
          ))}
          {days.map((d, ci) => {
            const list = occs.filter((o) => onDay(o, d) && !o.ev.allDay && sameDay(o.start, o.end || o.start));
            // jednoduché delenie prekrývajúcich sa udalostí do stĺpcov
            const lanes: number[] = [];
            const pos = list.map((o) => {
              let l = lanes.findIndex((end) => end <= o.start);
              if (l < 0) {
                l = lanes.length;
                lanes.push(0);
              }
              lanes[l] = Math.max(o.end, o.start + 30 * 60000);
              return l;
            });
            const nl = Math.max(1, lanes.length);
            return list.map((o, k) => {
              const s = new Date(o.start);
              const top = (s.getHours() + s.getMinutes() / 60) * PX;
              const h = Math.max(PX * 0.5, ((o.end - o.start) / 3600000) * PX);
              const w = (colW - 3) / nl;
              return (
                <Pressable
                  key={o.key}
                  onPress={() => openOcc(o)}
                  style={[st.blk, { left: ci * colW + 1.5 + pos[k] * w, top: top + 1, height: h - 2, width: w - 1, backgroundColor: o.ev.color + '22', borderLeftColor: o.ev.color }]}
                >
                  <T style={{ fontSize: 10, fontFamily: F.b, color: o.ev.color }}>{fmtTime(o.start)}</T>
                  <T style={{ fontSize: days.length > 1 ? 10.5 : 13, fontFamily: F.b, color: '#141414', lineHeight: days.length > 1 ? 13 : 17 }} numberOfLines={Math.max(1, Math.floor(h / 14) - 1)}>
                    {o.ev.title}
                  </T>
                  {days.length === 1 && !!o.ev.place && h > 50 && (
                    <T style={{ fontSize: 11.5, color: '#4B5058' }} numberOfLines={1}>
                      {o.ev.place}
                    </T>
                  )}
                </Pressable>
              );
            });
          })}
          {days.includes(today) && (
            <>
              <View style={{ position: 'absolute', top: ((now - today) / 3600000) * PX, left: days.indexOf(today) * colW, width: colW, height: 2, backgroundColor: RED }} />
              <View style={{ position: 'absolute', top: ((now - today) / 3600000) * PX - 4, left: days.indexOf(today) * colW - 4, width: 10, height: 10, borderRadius: 5, backgroundColor: RED }} />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

// zdieľaný vybraný deň (aby sa medzi zobrazeniami nestratil)
const dayRef = {
  v: dayStart(Date.now()),
  ls: new Set<() => void>(),
  set(d: number) {
    this.v = dayStart(d);
    this.ls.forEach((l) => l());
  },
};
function useSelDay(): [number, (d: number) => void] {
  const [, f] = useState(0);
  useEffect(() => {
    const l = () => f((x) => x + 1);
    dayRef.ls.add(l);
    return () => {
      dayRef.ls.delete(l);
    };
  }, []);
  return [dayRef.v, (d) => dayRef.set(d)];
}

function ListView() {
  const safeB = useSafeAreaInsets().bottom;
  const from = dayStart(Date.now());
  const occs = useOccs(from, from + 90 * DAY);
  const days: number[] = [];
  for (let i = 0; i < 90; i++) {
    const d = addDays(from, i);
    if (occs.some((o) => onDay(o, d)) || holidayOf(d)) days.push(d);
  }
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 190 + safeB }}>
      {days.length === 0 && <T style={{ textAlign: 'center', color: C.mute, marginTop: 40 }}>Žiadne udalosti v najbližších 3 mesiacoch</T>}
      {days.map((d) => (
        <View key={d}>
          <DayHead d={d} />
          {occs.some((o) => onDay(o, d)) && <DayList d={d} occs={occs} />}
        </View>
      ))}
    </ScrollView>
  );
}

export default function CalendarHome() {
  const safeB = useSafeAreaInsets().bottom;
  useCalendar();
  const view = getPrefs().view as View_;
  const [sel, setSel] = useSelDay();
  const [voice, setVoice] = useState(false);
  // počas diktovania skry spodnú lištu, aby neprekrývala mikrofón
  useEffect(() => {
    setTabsHidden(voice);
    return () => setTabsHidden(false);
  }, [voice]);
  const sd = new Date(sel);
  const y = sd.getFullYear();
  const m = sd.getMonth();
  const gridFrom = mondayOf(new Date(y, m, 1).getTime());
  const occs = useOccs(gridFrom, gridFrom + 42 * DAY);
  const [w, setW] = useState(380);
  const today = dayStart(Date.now());

  const shift = (dir: number) => {
    if (view === 'month') {
      const nd = new Date(y, m + dir, 1);
      const dd = Math.min(sd.getDate(), new Date(nd.getFullYear(), nd.getMonth() + 1, 0).getDate());
      setSel(new Date(nd.getFullYear(), nd.getMonth(), dd).getTime());
    } else setSel(addDays(sel, view === 'week' ? 7 * dir : dir));
  };
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(sel), i));
  const title =
    view === 'month'
      ? monthTitle(y, m)
      : view === 'week'
        ? `${new Date(week[0]).getDate()}. – ${new Date(week[6]).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })}`
        : new Date(sel).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

  const header = (
    <>
      <ModuleHeader
        m="cal"
        right={
          sel !== today ? (
            <Pressable hitSlop={8} onPress={() => setSel(today)} style={st.todayBtn}>
              <T style={{ fontFamily: F.b, fontSize: 13, color: M.dark }}>Dnes</T>
            </Pressable>
          ) : undefined
        }
      />
      <View style={st.seg}>
        {(
          [
            ['month', 'Mesiac'],
            ['week', 'Týždeň'],
            ['day', 'Deň'],
            ['list', 'Zoznam'],
          ] as [View_, string][]
        ).map(([k, l]) => (
          <Pressable key={k} onPress={() => setPrefs({ view: k })} style={[st.segI, view === k && st.segOn]}>
            <T style={[st.segT, view === k && { color: C.ink, fontFamily: F.xb }]}>{l}</T>
          </Pressable>
        ))}
      </View>
      {view !== 'list' && (
        <View style={st.mHead}>
          <Pressable hitSlop={10} style={st.arrow} onPress={() => shift(-1)}>
            <ChevronLeft size={22} color={C.ink} strokeWidth={2.4} />
          </Pressable>
          <T style={st.mTitle}>{title}</T>
          <Pressable hitSlop={10} style={st.arrow} onPress={() => shift(1)}>
            <ChevronRight size={22} color={C.ink} strokeWidth={2.4} />
          </Pressable>
        </View>
      )}
    </>
  );

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {view === 'month' ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 190 + safeB }} showsVerticalScrollIndicator={false}>
          {header}
          <View style={{ marginHorizontal: 14 }}>
            <MonthGrid y={y} m={m} sel={sel} onSel={setSel} occs={occs} />
          </View>
          <DayHead d={sel} />
          <DayList d={sel} occs={occs} />
          <Upcoming from={addDays(sel, 1)} />
        </ScrollView>
      ) : view === 'list' ? (
        <View style={{ flex: 1 }}>
          {header}
          <ListView />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {header}
          {view === 'week' ? <Timeline days={week} colW={(w - 54) / 7} /> : <Timeline days={[sel]} colW={w - 54} />}
        </View>
      )}

      {!voice && (
        <View style={[st.fabs, { bottom: safeB + 100 }]}>
          <Pressable onPress={() => setVoice(true)} style={({ pressed }) => [st.fabMic, pressed && { transform: [{ scale: 0.94 }] }]}>
            <Mic size={24} color={M.color} strokeWidth={2.3} />
          </Pressable>
          <Pressable onPress={() => newEventAt(view === 'month' && sel !== today ? sel + 8 * 3600000 : undefined)} style={({ pressed }) => [st.fab, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Plus size={22} color="#fff" strokeWidth={2.6} />
            <T style={{ color: '#fff', fontFamily: F.b, fontSize: 15 }}>Nová udalosť</T>
          </Pressable>
        </View>
      )}
      {voice && (
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,.25)' }]} onPress={() => setVoice(false)} />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
            <T style={st.voiceHint}>{'Napr. „zajtra o ôsmej obhliadka Sobrance“'}</T>
            <Dictation
              bottom={safeB}
              onCancel={() => setVoice(false)}
              onDone={(t) => {
                setVoice(false);
                if (!t.trim()) return;
                pendingVoice.text = t;
                nav.module('cal');
                nav.push({ name: 'calEvent', voice: true });
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
}
/** Text z diktovania pre editor udalosti. */
export const pendingVoice: { text: string } = { text: '' };
export { parseEvent };
// pre editor: aktuálne vybraný deň
export const selectedDay = () => dayRef.v;

const st = StyleSheet.create({
  seg: { flexDirection: 'row', marginHorizontal: 20, marginTop: 6, padding: 4, borderRadius: 14, backgroundColor: C.soft },
  segI: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.bg, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  segT: { fontFamily: F.b, fontSize: 13.5, color: C.mute },
  todayBtn: { paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: M.soft, justifyContent: 'center' },
  mHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 52, marginTop: 4 },
  arrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  mTitle: { fontFamily: F.xb, fontSize: 19, letterSpacing: -0.3, color: C.ink },
  wk: { flexDirection: 'row', marginTop: 2, marginBottom: 2 },
  wkT: { flex: 1, textAlign: 'center', fontSize: 12, fontFamily: F.b, color: C.mute },
  cell: { flex: 1, height: 52, alignItems: 'center', paddingTop: 4 },
  num: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  numT: { fontSize: 15, fontFamily: F.sb, color: C.ink },
  dots: { flexDirection: 'row', gap: 3, marginTop: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dayHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, marginTop: 14, marginBottom: 10 },
  dayT: { fontFamily: F.xb, fontSize: 17, color: C.ink },
  name: { fontSize: 13, color: C.mute, marginTop: 3 },
  cnt: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, height: 32, borderRadius: 16, backgroundColor: '#FFF6D1', maxWidth: 190 },
  list: { marginHorizontal: 20, borderRadius: 20, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  empty: { alignItems: 'center', justifyContent: 'center', height: 58 },
  ev: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  evFrom: { fontFamily: F.xb, fontSize: 14, color: C.ink },
  evTo: { fontSize: 12, color: C.mute, fontFamily: F.sb },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  evT: { fontFamily: F.b, fontSize: 15, color: C.ink },
  mi: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  mt: { fontSize: 12.5, color: C.mute },
  sec: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10, fontSize: 16, fontFamily: F.xb, color: C.ink },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  upDate: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  upD: { fontFamily: F.xb, fontSize: 17, lineHeight: 19 },
  upM: { fontFamily: F.b, fontSize: 9.5, letterSpacing: 0.5 },
  cdot: { width: 10, height: 10, borderRadius: 5 },
  fabs: { position: 'absolute', right: 18, bottom: 100, flexDirection: 'row', gap: 10, alignItems: 'center' },
  fabMic: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: '#C9ECEF', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#0A5560', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: M.color, elevation: 6, shadowColor: '#0A5560', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  allDay: { height: 20, borderRadius: 6, paddingHorizontal: 4, justifyContent: 'center' },
  blk: { position: 'absolute', borderRadius: 7, borderLeftWidth: 3, paddingHorizontal: 4, paddingVertical: 2, overflow: 'hidden' },
  voiceHint: { alignSelf: 'center', color: '#fff', fontFamily: F.b, fontSize: 13.5, marginBottom: 10, backgroundColor: 'rgba(0,0,0,.45)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden' },
});
