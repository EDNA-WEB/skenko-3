import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ChevronRight, Search, X, FolderOpen } from 'lucide-react-native';
import { C, F } from '../theme';
import { tr } from '../i18n';
import { Empty, T, Thumb } from '../components/ui';
import { ModLogo } from '../components/modui';
import { MODULES, ModuleKey } from '../modules';
import { docText, formatDate, norm, useStore } from '../store';
import { useOffice } from '../files';
import { noteText, noteTitle, useNotes } from '../notes';
import { fmtTime, getEvents, useCalendar } from '../calendar';
import { LOCALE } from '../i18n';
import { nav, officeRoute } from '../nav';

type Item = { key: string; m: ModuleKey; name: string; t: number; text: string; thumb?: string; sub: string; open: () => void; hitPage?: number };

/** Súbory zo všetkých modulov + globálne hľadanie. */
export default function Files({ search }: { search?: boolean }) {
  const scans = useStore();
  const office = useOffice();
  const notes = useNotes();
  useCalendar();
  const [q, setQ] = useState('');
  const [f, setF] = useState<ModuleKey | null>(null);

  const items: Item[] = [
    ...scans.map((d) => ({
      key: 's' + d.id,
      m: (d.kind === 'scan' ? 'scan' : 'pdf') as ModuleKey,
      name: d.name,
      t: d.updated,
      text: docText(d),
      thumb: d.pages[0]?.thumb,
      sub: `${d.pages.length} ${d.pages.length === 1 ? 'strana' : d.pages.length < 5 ? 'strany' : 'strán'}`,
      open: () => {
        nav.module(d.kind === 'scan' ? 'scan' : 'pdf');
        nav.push(d.kind === 'scan' ? { name: 'editor', id: d.id } : { name: 'pdfEditor', id: d.id });
      },
    })),
    ...office.map((o) => ({
      key: 'o' + o.id,
      m: o.kind,
      name: o.name,
      t: o.updated,
      text: o.name + '\n' + (o.preview ?? ''),
      sub: o.kind === 'text' ? `${o.words ?? 0} slov` : o.kind === 'slides' ? 'prezentácia' : 'tabuľka',
      open: () => {
        nav.module(o.kind);
        nav.push(officeRoute(o.kind, o.id));
      },
    })),
    ...getEvents().map((e) => ({
      key: 'e' + e.id,
      m: 'cal' as ModuleKey,
      name: e.title || 'Udalosť',
      t: e.updated,
      text: [e.title, e.place, e.desc].filter(Boolean).join('\n'),
      sub: `${new Date(e.start).toLocaleDateString(LOCALE)}${e.allDay ? '' : ' ' + fmtTime(e.start)}`,
      open: () => {
        nav.module('cal');
        nav.push({ name: 'calEvent', id: e.id });
      },
    })),
    ...notes.map((n) => ({
      key: 'n' + n.id,
      m: 'notes' as ModuleKey,
      name: noteTitle(n),
      t: n.updated,
      text: noteText(n) + '\n' + n.blocks.map((b) => (b.t === 'audio' ? b.name : '')).join(' '),
      sub: 'poznámka',
      open: () => {
        nav.module('notes');
        nav.push({ name: 'noteEditor', id: n.id });
      },
    })),
  ].sort((a, b) => b.t - a.t);

  const nq = norm(q.trim());
  const list = items.filter((i) => (!f || i.m === f) && (!nq || norm(i.text).includes(nq)));

  const snippet = (text: string) => {
    const n = norm(text);
    const at = n.indexOf(nq);
    if (at < 0) return null;
    const a = Math.max(0, at - 28);
    return (
      <>
        {a > 0 ? '…' : ''}
        {text.slice(a, at).replace(/\s+/g, ' ')}
        <T style={{ backgroundColor: C.y, fontFamily: F.sb }}>{text.slice(at, at + nq.length)}</T>
        {text.slice(at + nq.length, at + nq.length + 50).replace(/\s+/g, ' ')}…
      </>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <T style={{ fontFamily: F.xb, fontSize: 26, letterSpacing: -0.4 }}>{search ? 'Hľadať' : 'Súbory'}</T>
        <T style={{ color: C.mute, marginTop: 2 }}>{search ? 'V skenoch, dokumentoch, tabuľkách aj poznámkach' : 'Všetko zo SKENKO na jednom mieste'}</T>
      </View>
      <View style={st.search}>
        <Search size={18} color={C.mute} strokeWidth={2} />
        <TextInput value={q} onChangeText={setQ} autoFocus={search} placeholder={tr("Hľadať slovo alebo názov…")} placeholderTextColor={C.mute} style={st.searchIn} />
        {!!q && (
          <Pressable onPress={() => setQ('')} hitSlop={10}>
            <X size={18} color={C.mute} />
          </Pressable>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 12 }}>
        {[null, 'scan', 'text', 'sheets', 'slides', 'pdf', 'notes', 'cal'].map((k) => {
          const on = f === k;
          const M = k ? MODULES[k as ModuleKey] : null;
          return (
            <Pressable key={String(k)} onPress={() => setF(k as any)} style={[st.chip, on && { backgroundColor: M?.color ?? C.ink, borderColor: M?.color ?? C.ink }]}>
              <T style={[st.chipT, on && { color: M ? M.fg : '#fff' }]}>{M ? M.name : 'Všetko'}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} keyboardShouldPersistTaps="handled">
        {list.length === 0 ? (
          <Empty icon={<FolderOpen size={32} color={C.yd} />} title={nq ? 'Nič sa nenašlo' : 'Zatiaľ žiadne súbory'} text={nq ? 'Skús iné slovo.' : 'Vytvor prvý súbor tlačidlom + dole.'} />
        ) : (
          list.map((i) => (
            <Pressable key={i.key} onPress={i.open} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.soft }]}>
              {i.thumb ? <Thumb uri={i.thumb} style={{ width: 40, height: 52 }} /> : <ModLogo m={i.m} size={40} />}
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 14.5 }} numberOfLines={1}>
                  {i.name}
                </T>
                <T style={{ fontSize: 12, color: C.mute, marginTop: 2 }} numberOfLines={2}>
                  {nq ? snippet(i.text) ?? `${MODULES[i.m].name} · ${formatDate(i.t)}` : `${MODULES[i.m].name} · ${formatDate(i.t)} · ${i.sub}`}
                </T>
              </View>
              <ChevronRight size={16} color="#B6BBC4" />
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  search: { marginHorizontal: 20, marginTop: 12, marginBottom: 12, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchIn: { flex: 1, paddingVertical: 12, fontSize: 14.5, fontFamily: F.r, color: C.ink },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  chipT: { fontFamily: F.sb, fontSize: 13, color: C.ink2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 10 },
});
