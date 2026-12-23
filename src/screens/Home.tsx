import React, { useMemo, useState } from 'react';
import { newNote } from './NotesHome';
import { Note, deleteNote, duplicateNote, fmtDur, noteStats, noteText, noteTitle, patchNote, useNotes } from '../notes';
import { Alert, Share, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Search, ScanLine, Settings, Star, MoreVertical, ArrowDownUp, Lock, Smartphone, FolderPlus, FolderX, Share2, Pencil, Trash2, Copy } from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { ActionSheet, Empty, PromptModal, SheetItem, T } from '../components/ui';
import { BrandIcon, BrandKey } from '../brand/Logo';
import { Doc, deleteDoc, formatDate, formatSize, patchDoc, useStore } from '../store';
import { OfficeFile, deleteOffice, duplicateOffice, renameOffice, useOffice } from '../files';
import { nav, officeRoute, scanNew, sharePdf, withBusy } from '../nav';
import { isFav, toggleFav, useFav } from '../favorites';
import { addFolder, folderName, listPhoneFiles, removeFolder, useFolders } from '../phoneFolders';
import { openIncoming } from '../incoming';
import { duplicateDoc } from '../pdf';
import { tr } from '../i18n';

type Item = { key: string; k: BrandKey; name: string; t: number; meta: string; open: () => void; doc?: Doc; off?: OfficeFile; note?: Note };

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? `1 ${one}` : n >= 2 && n <= 4 ? `${n} ${few}` : `${n} ${many}`);

function dayGroup(t: number) {
  const d = new Date(t),
    now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Dnes';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Včera';
  if (now.getTime() - t < 7 * 864e5) return 'Tento týždeň';
  return 'Skôr';
}

export default function Home() {
  const docs = useStore();
  const office = useOffice();
  const notes = useNotes();
  const fav = useFav();
  const folders = useFolders();
  const [tab, setTab] = useState<0 | 1 | 2>(0);
  const [asc, setAsc] = useState(false);
  const [menu, setMenu] = useState<Item | null>(null);
  const [rename, setRename] = useState<Item | null>(null);

  const items: Item[] = useMemo(
    () =>
      [
        ...docs.map((d) => ({
          key: 's:' + d.id,
          k: (d.kind === 'scan' ? 'scan' : 'pdf') as BrandKey,
          name: d.name,
          t: d.updated,
          meta: [formatDate(d.updated), plural(d.pages.length, 'strana', 'strany', 'strán'), d.ocr === 'done' ? 'text rozpoznaný' : ''].filter(Boolean).join(' · '),
          open: () => nav.push(d.kind === 'scan' ? { name: 'editor', id: d.id } : { name: 'pdfEditor', id: d.id }),
          doc: d,
        })),
        ...office.map((f) => ({
          key: 'o:' + f.id,
          k: f.kind as BrandKey,
          name: f.name,
          t: f.updated,
          meta: [formatDate(f.updated), f.kind === 'sheets' ? plural(f.sheets ?? 1, 'hárok', 'hárky', 'hárkov') : f.kind === 'slides' ? plural(f.pages ?? 1, 'snímka', 'snímky', 'snímok') : plural(f.pages ?? 1, 'strana', 'strany', 'strán')].join(' · '),
          open: () => nav.push(officeRoute(f.kind, f.id)),
          off: f,
        })),
        ...notes.map((n) => {
          const ns = noteStats(n);
          return {
            key: 'n:' + n.id,
            k: 'notes' as BrandKey,
            name: noteTitle(n),
            t: n.updated,
            meta: [formatDate(n.updated), 'poznámka', ns.tasks ? `${ns.done}/${ns.tasks} úloh` : '', ns.audio ? `🎙 ${fmtDur(ns.audioDur)}` : ''].filter(Boolean).join(' · '),
            open: () => {
              nav.module('notes');
              nav.push({ name: 'noteEditor', id: n.id });
            },
            note: n,
          };
        }),
      ].sort((a, b) => (asc ? a.t - b.t : b.t - a.t)),
    [docs, office, notes, asc],
  );

  const list = tab === 2 ? items.filter((i) => fav.has(i.key)) : items;
  const phone = useMemo(() => (tab === 1 ? listPhoneFiles() : { files: [], broken: [] }), [tab, folders]);

  const menuItems = (i: Item): SheetItem[] => [
    { label: isFav(i.key) ? 'Odobrať z obľúbených' : 'Pridaj do obľúbených', icon: <Star size={20} color={C.ink} />, onPress: () => toggleFav(i.key) },
    ...(i.doc ? [{ label: 'Zdieľať', icon: <Share2 size={20} color={C.ink} />, onPress: () => sharePdf(i.doc!) }] : []),
    ...(i.note ? [{ label: 'Zdieľať', icon: <Share2 size={20} color={C.ink} />, onPress: () => Share.share({ message: noteText(i.note!) }) }] : []),
    { label: 'Premenovať', icon: <Pencil size={20} color={C.ink} />, onPress: () => setRename(i) },
    {
      label: 'Vytvoriť kópiu',
      icon: <Copy size={20} color={C.ink} />,
      onPress: () => (i.doc ? withBusy('Kopírujem…', () => duplicateDoc(i.doc!.id, tr(`${i.name} (kópia)`))) : i.note ? duplicateNote(i.note.id) : duplicateOffice(i.off!.id)),
    },
    {
      label: 'Zmazať',
      danger: true,
      icon: <Trash2 size={20} color={C.red} />,
      onPress: () =>
        Alert.alert(`Zmazať „${i.name}“?`, 'Dokument sa natrvalo odstráni.', [
          { text: 'Nie' },
          { text: 'Zmazať', style: 'destructive', onPress: () => (i.doc ? deleteDoc(i.doc.id) : i.note ? deleteNote(i.note.id) : deleteOffice(i.off!.id)) },
        ]),
    },
  ];

  let lastGroup = '';
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }} showsVerticalScrollIndicator={false} stickyHeaderIndices={[3]}>
        {/* hlavička */}
        <View style={s.top}>
          <BrandIcon k="suite" size={42} dark={isDark} />
          <Pressable onPress={() => nav.tab('search')} style={[s.search, { backgroundColor: C.soft, borderColor: C.line }]}>
            <Search size={19} color={C.mute} strokeWidth={2.2} />
            <T style={{ flex: 1, color: C.mute, fontSize: 15 }} numberOfLines={1}>
              Hľadať v súboroch
            </T>
            <Pressable hitSlop={10} onPress={scanNew}>
              <ScanLine size={20} color={C.mute} strokeWidth={2} />
            </Pressable>
          </Pressable>
          <Pressable onPress={() => nav.tab('settings')} style={[s.round, { backgroundColor: C.soft, borderColor: C.line }]}>
            <Settings size={20} color={C.ink} strokeWidth={2} />
          </Pressable>
        </View>

        {/* rýchle vytvorenie */}
        <View style={s.quick}>
          {(
            [
              ['scan', 'Skenovať', () => scanNew()],
              ['text', 'Dokument', () => nav.module('text')],
              ['sheets', 'Tabuľka', () => nav.module('sheets')],
              ['slides', 'Prezentácia', () => nav.module('slides')],
              ['pdf', 'PDF', () => nav.module('pdf')],
              ['notes', 'Poznámky', () => nav.module('notes')],
              ['cal', 'Kalendár', () => nav.module('cal')],
            ] as [BrandKey, string, () => void][]
          ).map(([k, l, on]) => (
            <Pressable key={k} onPress={on} style={({ pressed }) => [s.q, pressed && { transform: [{ scale: 0.95 }] }]}>
              <BrandIcon k={k} size={54} radius={0.32} />
              <T style={[s.qT, { color: C.ink2 }]}>{l}</T>
            </Pressable>
          ))}
        </View>

        <View style={[s.info, { backgroundColor: isDark ? '#2A2614' : '#FFF8DC', borderColor: isDark ? '#4A4020' : '#F5E3A0' }]}>
          <View style={[s.infoIc, { backgroundColor: C.y }]}>
            <Lock size={18} color="#111" strokeWidth={2.4} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.b, fontSize: 14 }}>Bez registrácie, bez reklám</T>
            <T style={{ fontSize: 12.5, color: C.ink2, marginTop: 1 }}>Všetky súbory ostávajú iba v tvojom telefóne.</T>
          </View>
        </View>

        {/* záložky (prilepené hore pri posúvaní) */}
        <View style={{ backgroundColor: C.bg }}>
          <View style={[s.tabs, { borderBottomColor: C.line }]}>
            {['Nedávne', 'V telefóne', 'Obľúbené'].map((t, i) => (
              <Pressable key={t} onPress={() => setTab(i as 0 | 1 | 2)} style={s.tab} hitSlop={6}>
                <T style={[s.tabT, { color: i === tab ? C.ink : C.mute }, i === tab && { fontFamily: F.xb }]}>{t}</T>
                {i === tab && <View style={[s.tabLine, { backgroundColor: C.y }]} />}
              </Pressable>
            ))}
          </View>
        </View>

        {tab === 1 ? (
          <View>
            {phone.files.map((f) => (
              <Pressable key={f.uri} onPress={() => openIncoming(f.uri, f.name, true)} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.soft }]}>
                <BrandIcon k={f.kind} size={44} radius={0.28} />
                <View style={{ flex: 1 }}>
                  <T style={s.name} numberOfLines={1}>
                    {f.name}
                  </T>
                  <View style={s.metaRow}>
                    <Smartphone size={12} color={C.mute} strokeWidth={2} />
                    <T style={s.meta} numberOfLines={1}>
                      {[f.modified ? formatDate(f.modified) : '', formatSize(f.size)].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                </View>
              </Pressable>
            ))}
            {folders.map((u) => (
              <View key={u} style={[s.folder, { borderColor: C.line }]}>
                <T style={{ flex: 1, fontFamily: F.sb, color: C.ink2 }} numberOfLines={1}>
                  📁 {folderName(u)}
                </T>
                <Pressable hitSlop={10} onPress={() => removeFolder(u)}>
                  <FolderX size={19} color={C.mute} strokeWidth={2} />
                </Pressable>
              </View>
            ))}
            {folders.length > 0 && phone.files.length === 0 && <T style={[s.meta, { paddingHorizontal: 20, paddingTop: 10 }]}>Priečinok nemá žiadne PDF, Word ani Excel súbory.</T>}
            <Pressable onPress={() => addFolder().catch(() => {})} style={({ pressed }) => [s.addFolder, { borderColor: C.line, backgroundColor: C.soft }, pressed && { opacity: 0.7 }]}>
              <FolderPlus size={22} color={C.ink} strokeWidth={2} />
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 14.5 }}>Pridať priečinok z telefónu</T>
                <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }}>Vyber priečinok (napr. Stiahnuté) a SKENKO v ňom ukáže PDF, Word a Excel súbory.</T>
              </View>
            </Pressable>
          </View>
        ) : list.length === 0 ? (
          <Empty
            icon={tab === 2 ? <Star size={30} color={C.yd} /> : <BrandIcon k="suite" size={40} dark={isDark} />}
            title={tab === 2 ? 'Obľúbené' : 'Zatiaľ tu nič nie je'}
            text={tab === 2 ? 'Hviezdičkou si označ súbory, ku ktorým sa chceš rýchlo vrátiť.' : 'Naskenuj papier alebo vytvor dokument tlačidlom +.'}
          />
        ) : (
          <View>
            <View style={s.secRow}>
              <View />
              <Pressable hitSlop={10} onPress={() => setAsc((a) => !a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ArrowDownUp size={17} color={C.mute} strokeWidth={2} />
              </Pressable>
            </View>
            {list.map((i) => {
              const g = dayGroup(i.t);
              const head = g !== lastGroup;
              lastGroup = g;
              const on = fav.has(i.key);
              return (
                <React.Fragment key={i.key}>
                  {head && <T style={s.group}>{g}</T>}
                  <Pressable onPress={i.open} onLongPress={() => setMenu(i)} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.soft }]}>
                    <BrandIcon k={i.k} size={44} radius={0.28} />
                    <View style={{ flex: 1 }}>
                      <T style={s.name} numberOfLines={1}>
                        {i.name}
                      </T>
                      <View style={s.metaRow}>
                        <Smartphone size={12} color={C.mute} strokeWidth={2} />
                        <T style={s.meta} numberOfLines={1}>
                          {i.meta}
                        </T>
                      </View>
                    </View>
                    <Pressable hitSlop={10} onPress={() => toggleFav(i.key)}>
                      <Star size={20} color={on ? C.y : C.mute} fill={on ? C.y : 'transparent'} strokeWidth={2} />
                    </Pressable>
                    <Pressable hitSlop={10} onPress={() => setMenu(i)}>
                      <MoreVertical size={20} color={C.mute} strokeWidth={2.2} />
                    </Pressable>
                  </Pressable>
                </React.Fragment>
              );
            })}
          </View>
        )}
        <T style={s.credit}>Developed by Matúš Bereš</T>
      </ScrollView>

      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} items={menu ? menuItems(menu) : []} />
      <PromptModal
        visible={!!rename}
        title="Premenovať"
        initial={rename?.name ?? ''}
        onCancel={() => setRename(null)}
        onOk={(v) => {
          const n = v.trim();
          if (rename && n) rename.doc ? patchDoc(rename.doc.id, { name: n }) : rename.note ? patchNote(rename.note.id, { title: n }) : renameOffice(rename.off!.id, n);
          setRename(null);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  search: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 15 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, paddingHorizontal: 12, paddingTop: 22 },
  q: { alignItems: 'center', gap: 8, width: '25%' },
  qT: { fontFamily: F.sb, fontSize: 12 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 22, padding: 13, borderRadius: 18, borderWidth: 1 },
  infoIc: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 26, paddingHorizontal: 20, marginTop: 14, borderBottomWidth: 1 },
  tab: { paddingVertical: 12 },
  tabT: { fontFamily: F.sb, fontSize: 16 },
  tabLine: { position: 'absolute', left: '20%', right: '20%', bottom: -1, height: 3, borderRadius: 2 },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, height: 34 },
  group: { fontFamily: F.b, fontSize: 13, color: C.mute, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 11 },
  name: { fontFamily: F.sb, fontSize: 15.5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  meta: { fontSize: 12.5, color: C.mute },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  addFolder: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, marginTop: 16, padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed' },
  credit: { textAlign: 'center', color: C.mute, opacity: 0.7, fontSize: 11.5, fontFamily: F.m, marginTop: 26 },
});
