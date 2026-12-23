import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { CheckSquare, Image as ImageIcon, Mic, NotebookPen, PenLine, Pin, PinOff, Search, Tag, Trash2, X } from 'lucide-react-native';
import { C, F } from '../theme';
import { ActionSheet, Empty, SheetItem, T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';
import { nav } from '../nav';
import { LABELS, LabelKey, Note, createNote, deleteNote, fmtDur, labelOf, notePreview, noteStats, noteText, noteTitle, patchNote, useNotes } from '../notes';
import { norm } from '../store';
import { LOCALE, tr } from '../i18n';

const M = MODULES.notes;

/** Nová poznámka (voliteľne hneď s nahrávaním alebo diktovaním). */
export function newNote(start?: 'rec' | 'dict', label?: LabelKey | null) {
  const n = createNote({ label: label ?? null });
  nav.module('notes');
  nav.push({ name: 'noteEditor', id: n.id, start });
}

function timeLabel(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  if (diff === 1) return tr('Včera');
  if (diff < 7) return d.toLocaleDateString(LOCALE, { weekday: 'short' });
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric' });
}
function groupOf(ts: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= start) return 'Dnes';
  if (ts >= start - 86400000) return 'Včera';
  if (ts >= start - 6 * 86400000) return 'Tento týždeň';
  return 'Skôr';
}

function Meta({ n }: { n: Note }) {
  const s = noteStats(n);
  if (!s.tasks && !s.audio && !s.photos) return null;
  return (
    <View style={st.meta}>
      {s.tasks > 0 && (
        <View style={st.mi}>
          <CheckSquare size={13} color={s.done === s.tasks ? M.color : C.mute} strokeWidth={2.2} />
          <T style={st.mt}>
            {s.done}/{s.tasks}
          </T>
        </View>
      )}
      {s.audio > 0 && (
        <View style={[st.mi, st.aud]}>
          <Mic size={12} color={M.color} strokeWidth={2.4} />
          <T style={[st.mt, { color: M.color }]}>{s.audio > 1 ? `${s.audio} × ` : ''}{fmtDur(s.audioDur)}</T>
        </View>
      )}
      {s.photos > 0 && (
        <View style={st.mi}>
          <ImageIcon size={13} color={C.mute} strokeWidth={2.2} />
          <T style={st.mt}>{s.photos}</T>
        </View>
      )}
    </View>
  );
}

export default function NotesHome() {
  const safeB = useSafeAreaInsets().bottom;
  const notes = useNotes();
  const [q, setQ] = useState('');
  const [label, setLabel] = useState<LabelKey | null>(null);
  const [menu, setMenu] = useState<Note | null>(null);
  const [labelFor, setLabelFor] = useState<Note | null>(null);

  const open = (n: Note) => nav.push({ name: 'noteEditor', id: n.id });
  const list = useMemo(() => {
    const qq = norm(q.trim());
    return [...notes]
      .filter((n) => (!label || n.label === label) && (!qq || norm(noteText(n) + ' ' + n.blocks.map((b) => (b.t === 'audio' ? b.name : '')).join(' ')).includes(qq)))
      .sort((a, b) => b.updated - a.updated);
  }, [notes, q, label]);
  const pinned = list.filter((n) => n.pinned);
  const rest = list.filter((n) => !n.pinned);
  const groups: [string, Note[]][] = [];
  for (const n of rest) {
    const g = groupOf(n.updated);
    const last = groups[groups.length - 1];
    if (last && last[0] === g) last[1].push(n);
    else groups.push([g, [n]]);
  }
  const recCount = notes.reduce((s, n) => s + noteStats(n).audio, 0);
  const plural = (k: number, a: string, b: string, c: string) => `${k} ${tr(k === 1 ? a : k >= 2 && k <= 4 ? b : c)}`;

  const menuItems: SheetItem[] = menu
    ? [
        {
          label: menu.pinned ? 'Odopnúť' : 'Pripnúť navrch',
          icon: menu.pinned ? <PinOff size={20} color={C.ink} /> : <Pin size={20} color={C.ink} />,
          onPress: () => patchNote(menu.id, { pinned: !menu.pinned }, false),
        },
        { label: 'Štítok', icon: <Tag size={20} color={C.ink} />, onPress: () => setLabelFor(menu) },
        {
          label: 'Vymazať',
          danger: true,
          icon: <Trash2 size={20} color={C.red} />,
          onPress: () =>
            Alert.alert(`${tr('Vymazať')} „${noteTitle(menu)}“?`, tr('Poznámka aj jej nahrávky a fotky sa natrvalo odstránia.'), [
              { text: tr('Nie') },
              { text: tr('Vymazať'), style: 'destructive', onPress: () => deleteNote(menu.id) },
            ]),
        },
      ]
    : [];
  const labelItems: SheetItem[] = labelFor
    ? [
        ...LABELS.map((l) => ({
          label: l.name + (labelFor.label === l.key ? '  ✓' : ''),
          icon: <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: l.color, margin: 3 }} />,
          onPress: () => patchNote(labelFor.id, { label: l.key }, false),
        })),
        { label: 'Bez štítku', icon: <X size={20} color={C.mute} />, onPress: () => patchNote(labelFor.id, { label: null }, false) },
      ]
    : [];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 190 + safeB }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <ModuleHeader m="notes" />
        <View style={{ paddingHorizontal: 20, paddingTop: 6 }}>
          <T style={st.h1}>Poznámky</T>
          <T style={st.sub}>
            {plural(notes.length, 'poznámka', 'poznámky', 'poznámok')}
            {recCount > 0 ? ` · ${plural(recCount, 'nahrávka', 'nahrávky', 'nahrávok')}` : ''}
          </T>
        </View>
        <View style={st.search}>
          <Search size={18} color={C.mute} strokeWidth={2.2} />
          <TextInput value={q} onChangeText={setQ} placeholder={tr('Hľadať v poznámkach aj nahrávkach')} placeholderTextColor={C.mute} style={st.sIn} />
          {!!q && (
            <Pressable hitSlop={10} onPress={() => setQ('')}>
              <X size={18} color={C.mute} strokeWidth={2.2} />
            </Pressable>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          {[{ key: null as LabelKey | null, name: 'Všetky', color: '' }, ...LABELS].map((l) => {
            const on = label === l.key;
            const n = l.key ? notes.filter((x) => x.label === l.key).length : notes.length;
            if (l.key && !n) return null;
            return (
              <Pressable key={l.name} onPress={() => setLabel(l.key)} style={[st.chip, on && { backgroundColor: M.color, borderColor: M.color }]}>
                {l.key && <View style={[st.cdot, { backgroundColor: on ? '#fff' : l.color }]} />}
                <T style={[st.chipT, on && { color: '#fff' }]}>{l.name}</T>
                <T style={[st.chipN, on && { color: 'rgba(255,255,255,.75)' }]}>{n}</T>
              </Pressable>
            );
          })}
        </ScrollView>

        {!notes.length ? (
          <View style={{ paddingTop: 30 }}>
            <Empty
              bg={M.soft}
              icon={<NotebookPen size={34} color={M.color} strokeWidth={1.8} />}
              title="Zatiaľ žiadne poznámky"
              text="Zapíš si rýchlo čokoľvek – text, zoznam úloh, fotku alebo nahrávku. Môžeš aj diktovať."
            />
          </View>
        ) : !list.length ? (
          <T style={st.none}>Nič sa nenašlo</T>
        ) : null}

        {pinned.length > 0 && (
          <>
            <T style={st.sec}>Pripnuté</T>
            <View style={st.grid}>
              {pinned.map((n) => {
                const lb = labelOf(n.label);
                return (
                  <Pressable key={n.id} onPress={() => open(n)} onLongPress={() => setMenu(n)} style={({ pressed }) => [st.card, pressed && { opacity: 0.8 }]}>
                    {lb && <View style={[st.lab, { backgroundColor: lb.color }]} />}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T style={st.ct} numberOfLines={1}>
                        {noteTitle(n)}
                      </T>
                      <Pin size={13} color={M.color} fill={M.color} strokeWidth={2} />
                    </View>
                    <T style={st.cx} numberOfLines={3}>
                      {notePreview(n)}
                    </T>
                    <View style={{ marginTop: 'auto', paddingTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <T style={st.time}>{timeLabel(n.updated)}</T>
                      <Meta n={n} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {groups.map(([g, ns]) => (
          <View key={g}>
            <T style={st.sec}>{g}</T>
            <View style={st.list}>
              {ns.map((n, i) => {
                const lb = labelOf(n.label);
                const pv = notePreview(n);
                return (
                  <Pressable key={n.id} onPress={() => open(n)} onLongPress={() => setMenu(n)} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { backgroundColor: C.soft }]}>
                    <View style={[st.dot, { backgroundColor: lb?.color ?? '#D5CCF5' }]} />
                    <View style={{ flex: 1 }}>
                      <T style={st.rt} numberOfLines={1}>
                        {noteTitle(n)}
                      </T>
                      <T style={st.rx} numberOfLines={1}>
                        <T style={{ color: C.ink2, fontFamily: F.sb, fontSize: 13 }}>{timeLabel(n.updated)}  </T>
                        {pv || tr('Bez ďalšieho textu')}
                      </T>
                      <Meta n={n} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[st.fabs, { bottom: safeB + 100 }]}>
        <Pressable onPress={() => newNote('rec', label)} style={({ pressed }) => [st.fabMic, pressed && { transform: [{ scale: 0.94 }] }]}>
          <Mic size={24} color={M.color} strokeWidth={2.3} />
        </Pressable>
        <Pressable onPress={() => newNote(undefined, label)} style={({ pressed }) => [st.fab, pressed && { transform: [{ scale: 0.97 }] }]}>
          <PenLine size={22} color="#fff" strokeWidth={2.4} />
          <T style={{ color: '#fff', fontFamily: F.b, fontSize: 15 }}>Nová poznámka</T>
        </Pressable>
      </View>

      <ActionSheet visible={!!menu} title={menu ? noteTitle(menu) : ''} items={menuItems} onClose={() => setMenu(null)} />
      <ActionSheet visible={!!labelFor} title={tr('Štítok')} items={labelItems} onClose={() => setLabelFor(null)} />
    </View>
  );
}

const st = StyleSheet.create({
  h1: { fontFamily: F.bl, fontSize: 30, letterSpacing: -0.8, color: C.ink },
  sub: { fontSize: 13.5, color: C.mute, marginTop: 2, fontFamily: F.m },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 14, marginBottom: 12, height: 46, borderRadius: 15, paddingHorizontal: 15, backgroundColor: C.soft },
  sIn: { flex: 1, fontSize: 15, color: C.ink, fontFamily: F.m, paddingVertical: 0 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  cdot: { width: 8, height: 8, borderRadius: 4 },
  chipT: { fontFamily: F.b, fontSize: 13.5, color: C.ink },
  chipN: { fontFamily: F.sb, fontSize: 12.5, color: C.mute },
  none: { textAlign: 'center', color: C.mute, marginTop: 40, fontFamily: F.m },
  sec: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10, fontSize: 16, fontFamily: F.xb, letterSpacing: -0.2, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 },
  card: { width: '47.8%', minHeight: 160, borderRadius: 22, padding: 14, paddingTop: 16, backgroundColor: M.soft, borderWidth: 1, borderColor: '#E9E2FD', overflow: 'hidden' },
  lab: { position: 'absolute', left: 14, top: 0, width: 26, height: 4, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  ct: { fontFamily: F.xb, fontSize: 15.5, flexShrink: 1, letterSpacing: -0.2, color: '#141414' },
  cx: { fontSize: 13, lineHeight: 18, color: '#4B5058', marginTop: 5 },
  time: { fontSize: 12, color: C.mute, fontFamily: F.sb },
  meta: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  mi: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  aud: { backgroundColor: '#EEE7FF', paddingHorizontal: 7, height: 20, borderRadius: 10 },
  mt: { fontSize: 11.5, fontFamily: F.b, color: C.mute },
  list: { marginHorizontal: 20, borderRadius: 20, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  sep: { borderTopWidth: 1, borderTopColor: C.line },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
  rt: { fontFamily: F.b, fontSize: 15, color: C.ink },
  rx: { fontSize: 13, color: C.mute, marginTop: 2 },
  fabs: { position: 'absolute', right: 18, bottom: 100, flexDirection: 'row', gap: 10, alignItems: 'center' },
  fabMic: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E3D9FD', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#3B1E8C', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: M.color, elevation: 6, shadowColor: '#3B1E8C', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
});
