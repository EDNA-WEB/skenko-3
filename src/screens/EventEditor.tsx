import React, { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Bell, Check, ChevronLeft, ChevronRight, Clock, MapPin, NotebookPen, Plus, Repeat as RepeatIcon, Trash2, X } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { MODULES } from '../modules';
import { nav } from '../nav';
import { COLORS, DAY, Repeat, REPEAT_LABEL, addDays, askNotifyPermission, dayStart, deleteEvent, exactAlarmStatus, getEvent, holidayOf, monthTitle, namesOf, remindLabel, requestExactAlarm, saveEvent } from '../calendar';
import { createNote, getNote, noteStats, noteTitle, useNotes, fmtDur } from '../notes';
import { LOCALE, tr } from '../i18n';
import { pendingVoice, selectedDay } from './CalendarHome';
import { parseEvent } from '../voiceEvent';

const M = MODULES.cal;
const RED = '#E5383B';
const REMINDS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];
const WK = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];

function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.bg} onPress={onClose}>
        <Pressable style={st.sheet}>
          <View style={st.grab} />
          <T style={st.sheetT}>{title}</T>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function DatePick({ value, onPick }: { value: number; onPick: (d: number) => void }) {
  const [ym, setYm] = useState(() => {
    const d = new Date(value);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const first = new Date(ym.y, ym.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(ym.y, ym.m + 1, 0).getDate();
  const today = dayStart(Date.now());
  const cells = Array.from({ length: Math.ceil((lead + n) / 7) * 7 }, (_, i) => i - lead + 1);
  return (
    <View>
      <View style={st.pmHead}>
        <Pressable hitSlop={10} style={st.arrow} onPress={() => setYm(({ y, m }) => (m ? { y, m: m - 1 } : { y: y - 1, m: 11 }))}>
          <ChevronLeft size={20} color={C.ink} strokeWidth={2.4} />
        </Pressable>
        <T style={{ fontFamily: F.xb, fontSize: 17 }}>{monthTitle(ym.y, ym.m)}</T>
        <Pressable hitSlop={10} style={st.arrow} onPress={() => setYm(({ y, m }) => (m < 11 ? { y, m: m + 1 } : { y: y + 1, m: 0 }))}>
          <ChevronRight size={20} color={C.ink} strokeWidth={2.4} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WK.map((w, i) => (
          <T key={w} style={[st.wkT, i >= 5 && { color: RED }]}>
            {w}
          </T>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (d < 1 || d > n) return <View key={i} style={st.pc} />;
            const t = new Date(ym.y, ym.m, d).getTime();
            const on = t === dayStart(value);
            const h = holidayOf(t);
            return (
              <Pressable key={i} style={st.pc} onPress={() => onPick(t)}>
                <View style={[st.pn, t === today && { borderWidth: 1.5, borderColor: M.color }, on && { backgroundColor: M.color }]}>
                  <T style={[{ fontSize: 15, fontFamily: F.sb }, (i >= 5 || h?.off) && { color: RED }, on && { color: '#fff', fontFamily: F.xb }]}>{d}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function TimePick({ value, onPick }: { value: number; onPick: (h: number, m: number) => void }) {
  const d = new Date(value);
  const [h, setH] = useState(d.getHours());
  const [mi, setMi] = useState(d.getMinutes());
  return (
    <View>
      <T style={st.tl}>Hodina</T>
      <View style={st.grid}>
        {Array.from({ length: 24 }, (_, i) => (
          <Pressable key={i} onPress={() => setH(i)} style={[st.tb, h === i && { backgroundColor: M.color }]}>
            <T style={[st.tbT, h === i && { color: '#fff' }]}>{i}</T>
          </Pressable>
        ))}
      </View>
      <T style={st.tl}>Minúty</T>
      <View style={st.grid}>
        {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
          <Pressable key={m} onPress={() => setMi(m)} style={[st.tb, { width: '15%' }, mi === m && { backgroundColor: M.color }]}>
            <T style={[st.tbT, mi === m && { color: '#fff' }]}>{String(m).padStart(2, '0')}</T>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => onPick(h, mi)} style={st.ok}>
        <T style={{ color: '#fff', fontFamily: F.b, fontSize: 15.5 }}>
          {tr('Nastaviť')} {h}:{String(mi).padStart(2, '0')}
        </T>
      </Pressable>
    </View>
  );
}

export default function EventEditor({ id, start, allDay: allDay0, voice, noteId: noteId0 }: { id?: string; start?: number; allDay?: boolean; voice?: boolean; noteId?: string }) {
  const notes = useNotes();
  const orig = id ? getEvent(id) : undefined;
  const init = useMemo(() => {
    if (orig) return { ...orig };
    let s = start ?? 0;
    let ad = !!allDay0;
    let title = '';
    if (voice && pendingVoice.text) {
      const p = parseEvent(pendingVoice.text);
      pendingVoice.text = '';
      title = p.title;
      s = p.start;
      ad = p.allDay;
      return { title, start: s, end: p.end, allDay: ad, color: COLORS[0], repeat: 'none' as Repeat, remind: ad ? [] : [30], place: '', noteId: noteId0, desc: '' };
    }
    if (!s) {
      const base = new Date(Math.max(selectedDay(), dayStart(Date.now())));
      const now = new Date();
      if (dayStart(base) === dayStart(now)) base.setHours(now.getHours() + 1, 0, 0, 0);
      else base.setHours(8, 0, 0, 0);
      s = base.getTime();
    }
    return { title, start: s, end: s + 3600000, allDay: ad, color: COLORS[0], repeat: 'none' as Repeat, remind: [30], place: '', noteId: noteId0, desc: '' };
  }, []);
  const [f, setF] = useState(init);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [sheet, setSheet] = useState<null | 'sd' | 'st' | 'ed' | 'et' | 'rep' | 'rem' | 'note'>(null);
  const [exactOk, setExactOk] = useState(true);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);

  useEffect(() => {
    exactAlarmStatus().then(setExactOk);
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) {
        setSheet(null);
        return true;
      }
      if (dirty) {
        confirmLeave();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [sheet, dirty, f]);

  const confirmLeave = () =>
    Alert.alert(tr('Zahodiť zmeny?'), '', [
      { text: tr('Nie') },
      { text: tr('Zahodiť'), style: 'destructive', onPress: () => nav.back() },
    ]);

  const save = async () => {
    if (!f.title.trim()) return Alert.alert(tr('Chýba názov'), tr('Napíš, čo sa bude diať.'));
    let end = f.end;
    if (f.allDay) end = Math.max(dayStart(f.end), dayStart(f.start));
    else if (end < f.start) end = f.start;
    saveEvent({ ...(orig ? { id: orig.id } : {}), title: f.title.trim(), start: f.allDay ? dayStart(f.start) : f.start, end: f.allDay ? end : end, allDay: f.allDay, color: f.color, repeat: f.repeat, remind: f.remind, place: f.place?.trim() || undefined, noteId: f.noteId, desc: f.desc?.trim() || undefined });
    nav.back();
    if (f.remind.length)
      askNotifyPermission().then((ok) => {
        if (!ok) Alert.alert(tr('Pripomienky sú vypnuté'), tr('Povoľ SKENKO upozornenia v nastaveniach telefónu, inak pripomienka nepríde.'));
      });
  };

  const setDay = (which: 'start' | 'end', d: number) => {
    const cur = new Date(which === 'start' ? f.start : f.end);
    const nd = new Date(d);
    nd.setHours(cur.getHours(), cur.getMinutes(), 0, 0);
    if (which === 'start') {
      const len = f.end - f.start;
      set({ start: nd.getTime(), end: nd.getTime() + Math.max(0, len) });
    } else set({ end: Math.max(nd.getTime(), f.allDay ? dayStart(f.start) : f.start) });
    setSheet(null);
  };
  const setTime = (which: 'start' | 'end', h: number, m: number) => {
    const nd = new Date(which === 'start' ? f.start : f.end);
    nd.setHours(h, m, 0, 0);
    if (which === 'start') {
      const len = f.end - f.start;
      set({ start: nd.getTime(), end: nd.getTime() + Math.max(0, len) });
    } else {
      let t = nd.getTime();
      if (t < f.start) t = addDays(t, 1);
      set({ end: t });
    }
    setSheet(null);
  };

  const dayLabel = (t: number) => new Date(t).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
  const timeLabel = (t: number) => new Date(t).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
  const note = f.noteId ? getNote(f.noteId) : undefined;
  const ns = note ? noteStats(note) : null;
  const sh = holidayOf(f.start);
  const names = namesOf(f.start);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={st.top}>
        <Pressable hitSlop={10} onPress={() => (dirty ? confirmLeave() : nav.back())}>
          <T style={{ color: C.ink2, fontFamily: F.b, fontSize: 16 }}>Zrušiť</T>
        </Pressable>
        <T style={{ fontFamily: F.xb, fontSize: 17 }}>{orig ? 'Upraviť udalosť' : 'Nová udalosť'}</T>
        <Pressable onPress={save} style={({ pressed }) => [st.save, pressed && { opacity: 0.85 }]}>
          <T style={{ color: '#fff', fontFamily: F.b, fontSize: 15 }}>Uložiť</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <TextInput value={f.title} onChangeText={(t) => set({ title: t })} placeholder={tr('Názov udalosti')} placeholderTextColor="#C4C7CE" style={st.bigIn} autoFocus={!orig && !voice} multiline submitBehavior="blurAndSubmit" />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {COLORS.map((c) => (
            <Pressable key={c} onPress={() => set({ color: c })} style={[st.col, { backgroundColor: c }, f.color === c && st.colOn]}>
              {f.color === c && <Check size={16} color="#fff" strokeWidth={3} />}
            </Pressable>
          ))}
        </View>

        <View style={st.card}>
          <View style={[st.field, st.sep]}>
            <Clock size={20} color={M.color} strokeWidth={2.2} />
            <T style={[st.fl, { flex: 1 }]}>Celý deň</T>
            <Switch value={!!f.allDay} onValueChange={(v) => set({ allDay: v, remind: v && f.remind.every((r) => r < 1440) && f.remind.length ? [] : f.remind })} trackColor={{ true: M.color, false: C.line }} thumbColor="#fff" />
          </View>
          <View style={[st.field, st.sep]}>
            <View style={{ width: 20 }} />
            <T style={[st.fl, { flex: 1 }]}>Začiatok</T>
            <Pressable onPress={() => setSheet('sd')} style={st.chip}>
              <T style={st.chipT}>{dayLabel(f.start)}</T>
            </Pressable>
            {!f.allDay && (
              <Pressable onPress={() => setSheet('st')} style={[st.chip, { backgroundColor: M.soft }]}>
                <T style={[st.chipT, { color: M.dark }]}>{timeLabel(f.start)}</T>
              </Pressable>
            )}
          </View>
          <View style={st.field}>
            <View style={{ width: 20 }} />
            <T style={[st.fl, { flex: 1 }]}>Koniec</T>
            <Pressable onPress={() => setSheet('ed')} style={st.chip}>
              <T style={st.chipT}>{dayLabel(f.allDay ? Math.max(f.end, f.start) : f.end)}</T>
            </Pressable>
            {!f.allDay && (
              <Pressable onPress={() => setSheet('et')} style={st.chip}>
                <T style={st.chipT}>{timeLabel(f.end)}</T>
              </Pressable>
            )}
          </View>
        </View>
        {(sh || names) && (
          <T style={{ color: sh?.off ? RED : C.mute, fontSize: 12.5, marginTop: 8, marginLeft: 6, fontFamily: F.sb }}>
            {[sh ? tr(sh.name) : '', names ? `${tr('meniny')} ${names}` : ''].filter(Boolean).join(' · ')}
          </T>
        )}

        <View style={st.card}>
          <Pressable onPress={() => setSheet('rep')} style={[st.field, st.sep]}>
            <RepeatIcon size={20} color={C.ink2} strokeWidth={2.2} />
            <T style={[st.fl, { flex: 1 }]}>Opakovať</T>
            <T style={[st.fv, f.repeat !== 'none' && { color: M.dark }]}>{tr(REPEAT_LABEL[f.repeat])} ›</T>
          </Pressable>
          <Pressable onPress={() => setSheet('rem')} style={st.field}>
            <Bell size={20} color={C.ink2} strokeWidth={2.2} />
            <T style={[st.fl, { flex: 1 }]}>Pripomenúť</T>
            <T style={[st.fv, f.remind.length > 0 && { color: M.dark }, { maxWidth: 190, textAlign: 'right' }]} numberOfLines={2}>
              {f.remind.length ? [...f.remind].sort((a, b) => a - b).map(remindLabel).join(', ') : tr('Nie')} ›
            </T>
          </Pressable>
        </View>
        {f.remind.length > 0 && !exactOk && (
          <Pressable onPress={() => requestExactAlarm().then(() => exactAlarmStatus().then(setExactOk))}>
            <T style={{ color: C.mute, fontSize: 12.5, marginTop: 8, marginLeft: 6 }}>
              {tr('Pripomienka môže prísť o pár minút neskôr.')} <T style={{ color: M.dark, fontFamily: F.b, fontSize: 12.5 }}>{tr('Povoliť presný čas ›')}</T>
            </T>
          </Pressable>
        )}

        <View style={st.card}>
          <View style={[st.field, st.sep]}>
            <MapPin size={20} color={C.ink2} strokeWidth={2.2} />
            <View style={{ flex: 1 }}>
              <TextInput value={f.place} onChangeText={(t) => set({ place: t })} placeholder={tr('Miesto alebo adresa')} placeholderTextColor={C.mute} style={st.inp} />
              {!!f.place?.trim() && (
                <Pressable hitSlop={6} onPress={() => Linking.openURL(`geo:0,0?q=${encodeURIComponent(f.place!.trim())}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.place!.trim())}`))}>
                  <T style={{ fontSize: 12.5, color: M.dark, fontFamily: F.b, marginTop: 2 }}>Navigovať ›</T>
                </Pressable>
              )}
            </View>
          </View>
          <Pressable onPress={() => (note ? (nav.module('notes'), nav.push({ name: 'noteEditor', id: note.id })) : setSheet('note'))} onLongPress={() => setSheet('note')} style={st.field}>
            <NotebookPen size={20} color={MODULES.notes.color} strokeWidth={2.2} />
            <View style={{ flex: 1 }}>
              <T style={st.fl}>{note ? noteTitle(note) : tr('Prepojiť s poznámkou')}</T>
              <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }}>
                {note
                  ? [ns!.tasks ? `${ns!.done}/${ns!.tasks} ${tr('úloh')}` : '', ns!.audio ? `🎙 ${fmtDur(ns!.audioDur)}` : '', ns!.photos ? `📷 ${ns!.photos}` : ''].filter(Boolean).join(' · ') || tr('Otvoriť poznámku')
                  : tr('Úlohy, fotky a nahrávky k udalosti')}
              </T>
            </View>
            {note ? (
              <Pressable hitSlop={10} onPress={() => set({ noteId: undefined })}>
                <X size={18} color={C.mute} strokeWidth={2.2} />
              </Pressable>
            ) : (
              <T style={st.fv}>›</T>
            )}
          </Pressable>
        </View>

        <View style={[st.card, { padding: 14 }]}>
          <TextInput value={f.desc} onChangeText={(t) => set({ desc: t })} placeholder={tr('Poznámka k udalosti…')} placeholderTextColor={C.mute} style={[st.inp, { minHeight: 60 }]} multiline textAlignVertical="top" />
        </View>

        {orig && (
          <Pressable
            onPress={() =>
              Alert.alert(tr('Vymazať udalosť?'), orig.repeat !== 'none' ? tr('Vymažú sa aj všetky jej opakovania.') : '', [
                { text: tr('Nie') },
                {
                  text: tr('Vymazať'),
                  style: 'destructive',
                  onPress: () => {
                    deleteEvent(orig.id);
                    nav.back();
                  },
                },
              ])
            }
            style={st.del}
          >
            <Trash2 size={19} color={RED} strokeWidth={2.2} />
            <T style={{ color: RED, fontFamily: F.b, fontSize: 15 }}>Vymazať udalosť</T>
          </Pressable>
        )}
      </ScrollView>

      <Sheet visible={sheet === 'sd' || sheet === 'ed'} onClose={() => setSheet(null)} title={sheet === 'ed' ? tr('Koniec') : tr('Začiatok')}>
        <DatePick value={sheet === 'ed' ? f.end : f.start} onPick={(d) => setDay(sheet === 'ed' ? 'end' : 'start', d)} />
      </Sheet>
      <Sheet visible={sheet === 'st' || sheet === 'et'} onClose={() => setSheet(null)} title={sheet === 'et' ? tr('Čas konca') : tr('Čas začiatku')}>
        {(sheet === 'st' || sheet === 'et') && <TimePick value={sheet === 'et' ? f.end : f.start} onPick={(h, m) => setTime(sheet === 'et' ? 'end' : 'start', h, m)} />}
      </Sheet>
      <Sheet visible={sheet === 'rep'} onClose={() => setSheet(null)} title={tr('Opakovať')}>
        {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => (
          <Pressable
            key={r}
            onPress={() => {
              set({ repeat: r });
              setSheet(null);
            }}
            style={st.opt}
          >
            <T style={[st.optT, f.repeat === r && { color: M.dark, fontFamily: F.xb }]}>{tr(REPEAT_LABEL[r])}</T>
            {f.repeat === r && <Check size={20} color={M.color} strokeWidth={2.6} />}
          </Pressable>
        ))}
      </Sheet>
      <Sheet visible={sheet === 'rem'} onClose={() => setSheet(null)} title={tr('Pripomenúť')}>
        <ScrollView style={{ maxHeight: 420 }}>
          {REMINDS.map((r) => {
            const on = f.remind.includes(r);
            return (
              <Pressable key={r} onPress={() => set({ remind: on ? f.remind.filter((x) => x !== r) : [...f.remind, r] })} style={st.opt}>
                <T style={[st.optT, on && { color: M.dark, fontFamily: F.xb }]}>{f.allDay && r < 1440 ? `${remindLabel(r)} (${tr('od 9:00')})` : remindLabel(r)}</T>
                <View style={[st.cb, on && { backgroundColor: M.color, borderColor: M.color }]}>{on && <Check size={14} color="#fff" strokeWidth={3} />}</View>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable onPress={() => setSheet(null)} style={st.ok}>
          <T style={{ color: '#fff', fontFamily: F.b, fontSize: 15.5 }}>Hotovo</T>
        </Pressable>
      </Sheet>
      <Sheet visible={sheet === 'note'} onClose={() => setSheet(null)} title={tr('Prepojiť s poznámkou')}>
        <Pressable
          onPress={() => {
            const n = createNote({ title: f.title.trim() });
            set({ noteId: n.id });
            setSheet(null);
          }}
          style={st.opt}
        >
          <Plus size={20} color={MODULES.notes.color} strokeWidth={2.4} />
          <T style={[st.optT, { flex: 1, color: MODULES.notes.color, fontFamily: F.b }]}>Nová poznámka k udalosti</T>
        </Pressable>
        <ScrollView style={{ maxHeight: 380 }}>
          {[...notes]
            .sort((a, b) => b.updated - a.updated)
            .slice(0, 40)
            .map((n) => (
              <Pressable
                key={n.id}
                onPress={() => {
                  set({ noteId: n.id });
                  setSheet(null);
                }}
                style={st.opt}
              >
                <T style={[st.optT, { flex: 1 }]} numberOfLines={1}>
                  {noteTitle(n)}
                </T>
                {f.noteId === n.id && <Check size={20} color={M.color} strokeWidth={2.6} />}
              </Pressable>
            ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, height: 58, borderBottomWidth: 1, borderBottomColor: C.line },
  save: { height: 38, paddingHorizontal: 18, borderRadius: 19, backgroundColor: M.color, justifyContent: 'center' },
  bigIn: { fontFamily: F.bl, fontSize: 25, letterSpacing: -0.5, color: C.ink, padding: 0 },
  col: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  colOn: { transform: [{ scale: 1.12 }] },
  card: { marginTop: 16, borderRadius: 20, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  sep: { borderBottomWidth: 1, borderBottomColor: C.line },
  fl: { fontFamily: F.b, fontSize: 15, color: C.ink },
  fv: { fontFamily: F.sb, fontSize: 14, color: C.mute },
  chip: { paddingHorizontal: 11, height: 36, borderRadius: 10, backgroundColor: C.soft, justifyContent: 'center' },
  chipT: { fontFamily: F.b, fontSize: 13.5, color: C.ink },
  inp: { fontSize: 15, fontFamily: F.m, color: C.ink, padding: 0 },
  del: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 26, height: 50, borderRadius: 16, backgroundColor: '#FDECEC' },
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 34 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#DADDE2', marginBottom: 12 },
  sheetT: { fontFamily: F.xb, fontSize: 18, marginBottom: 10 },
  pmHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  wkT: { flex: 1, textAlign: 'center', fontSize: 12, fontFamily: F.b, color: C.mute, marginBottom: 4 },
  pc: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  pn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  tl: { fontFamily: F.b, color: C.mute, fontSize: 13, marginTop: 6, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tb: { width: '15.2%', height: 42, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  tbT: { fontFamily: F.b, fontSize: 15, color: C.ink },
  ok: { marginTop: 18, height: 50, borderRadius: 25, backgroundColor: M.color, alignItems: 'center', justifyContent: 'center' },
  opt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  optT: { fontFamily: F.sb, fontSize: 16, color: C.ink },
  cb: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: '#C9CDD4', alignItems: 'center', justifyContent: 'center' },
});
