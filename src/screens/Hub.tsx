import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ArrowUpRight, Camera, ChevronRight, FileDown, FilePlus2, Plus, Search, Settings, TablePropertiesIcon, NotebookPen } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { ModLogo } from '../components/modui';
import { BrandIcon, FRAME } from '../brand/Logo';
import { MODULES, ModuleKey } from '../modules';
import { formatDate, useStore } from '../store';
import { useOffice } from '../files';
import { nav, officeRoute, scanNew } from '../nav';
import { openPdfFlow } from './PdfHome';
import { newTextDoc } from './TextHome';
import { newSheetFile } from './SheetsHome';
import { newSlidesFile } from './SlidesHome';
import { newNote } from './NotesHome';
import { useNotes } from '../notes';

type Recent = { m: ModuleKey; name: string; t: number; meta: string; open: () => void };


function Bg({ from, to, mark, markColor, markSize = 210, id }: { from: string; to: string; mark?: boolean; markColor?: string; markSize?: number; id: string }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {mark && (
        <View style={{ position: 'absolute', right: -markSize * 0.3, bottom: -markSize * 0.36 }}>
          <Svg width={markSize} height={markSize} viewBox="0 0 100 100">
            <Path d={FRAME} stroke={markColor} strokeWidth={7.5} strokeLinecap="round" fill="none" />
          </Svg>
        </View>
      )}
    </View>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 10 ? 'Dobré ráno' : h < 18 ? 'Dobrý deň' : 'Dobrý večer';
}

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? `1 ${one}` : n >= 2 && n <= 4 ? `${n} ${few}` : `${n} ${many}`);

export default function Hub() {
  const scans = useStore();
  const office = useOffice();
  const notes = useNotes();
  const counts: Record<ModuleKey, number> = {
    scan: scans.filter((d) => d.kind === 'scan').length,
    text: office.filter((f) => f.kind === 'text').length,
    sheets: office.filter((f) => f.kind === 'sheets').length,
    slides: office.filter((f) => f.kind === 'slides').length,
    pdf: scans.length,
    notes: notes.length,
    cal: 0,
  };
  const recent: Recent[] = [
    ...scans.map((d) => ({
      m: (d.kind === 'scan' ? 'scan' : 'pdf') as ModuleKey,
      name: d.name,
      t: d.updated,
      meta: plural(d.pages.length, 'strana', 'strany', 'strán') + (d.ocr === 'done' ? ' · text rozpoznaný' : ''),
      open: () => {
        if (d.kind === 'scan') {
          nav.module('scan');
          nav.push({ name: 'editor', id: d.id });
        } else {
          nav.module('pdf');
          nav.push({ name: 'pdfEditor', id: d.id });
        }
      },
    })),
    ...office.map((f) => ({
      m: f.kind as ModuleKey,
      name: f.name,
      t: f.updated,
      meta: f.kind === 'sheets' ? plural(f.sheets ?? 1, 'hárok', 'hárky', 'hárkov') : plural(f.pages ?? 1, 'strana', 'strany', 'strán'),
      open: () => {
        nav.module(f.kind);
        nav.push(officeRoute(f.kind, f.id));
      },
    })),
  ]
    .sort((a, b) => b.t - a.t)
    .slice(0, 4);

  const quick = [
    { label: 'Nový sken', Icon: Camera, m: 'scan' as ModuleKey, on: () => { nav.module('scan'); scanNew(); } },
    { label: 'Nový dokument', Icon: FilePlus2, m: 'text' as ModuleKey, on: () => { nav.module('text'); newTextDoc(); } },
    { label: 'Nová tabuľka', Icon: TablePropertiesIcon, m: 'sheets' as ModuleKey, on: () => { nav.module('sheets'); newSheetFile(); } },
    { label: 'Rýchla poznámka', Icon: NotebookPen, m: 'notes' as ModuleKey, on: () => newNote() },
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      {/* Hlavička */}
      <View style={st.top}>
        <BrandIcon k="suite" size={44} />
        <View style={{ flex: 1 }}>
          <T style={st.hello}>{greeting()}</T>
          <T style={st.nm}>
            SCANKO <T style={[st.nm, { color: '#E8B400' }]}>3</T>
          </T>
        </View>
        <Pressable style={st.round} hitSlop={6} onPress={() => nav.tab('settings')}>
          <Settings size={20} color={C.ink} strokeWidth={2} />
        </Pressable>
      </View>

      <Pressable style={st.search} onPress={() => nav.tab('search')}>
        <Search size={18} color={C.mute} strokeWidth={2.2} />
        <T style={{ color: C.mute, fontSize: 14.5, flex: 1 }}>Hľadať v skenoch, dokumentoch, tabuľkách</T>
      </Pressable>

      {/* Scan – hlavná karta */}
      <Pressable onPress={() => nav.module('scan')} style={({ pressed }) => [st.hero, pressed && st.pressed]}>
        <Bg id="hs" from="#FFD84A" to="#FFC107" mark markColor="rgba(20,20,20,.06)" markSize={230} />
        <View style={st.heroTop}>
          <BrandIcon k="scan" inverse size={50} />
          <View style={st.chipDark}>
            <T style={{ color: '#141414', fontFamily: F.b, fontSize: 12 }}>{plural(counts.scan, 'dokument', 'dokumenty', 'dokumentov')}</T>
          </View>
        </View>
        <T style={st.heroTitle}>SCANKO Scan</T>
        <T style={st.heroSub}>Skenuj papiere do PDF, rozpoznaj každé slovo a uprav hotové PDF.</T>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Pressable
            onPress={() => {
              nav.module('scan');
              scanNew();
            }}
            style={({ pressed }) => [st.cta, pressed && { opacity: 0.85 }]}
          >
            <Camera size={18} color="#FFCC1A" strokeWidth={2.2} />
            <T style={{ color: '#fff', fontFamily: F.b, fontSize: 14.5 }}>Skenovať</T>
          </Pressable>
          <View style={st.ctaGhost}>
            <T style={{ color: '#141414', fontFamily: F.b, fontSize: 14 }}>Otvoriť</T>
            <ArrowUpRight size={17} color="#141414" strokeWidth={2.4} />
          </View>
        </View>
      </Pressable>

      {/* Text + Sheets, Slides + Notes */}
      {([['text', 'sheets'], ['slides', 'notes']] as const).map((pair) => (
      <View style={st.duo} key={pair[0]}>
        {pair.map((k) => {
          const M = MODULES[k];
          const g = ({ text: ['#4A86F2', '#1F52C7'], sheets: ['#2AA565', '#106B3A'], slides: ['#FF9A3D', '#D4590A'], notes: ['#9468F2', '#5631BE'] } as const)[k];
          return (
            <Pressable key={k} onPress={() => nav.module(k)} style={({ pressed }) => [st.tile, pressed && st.pressed]}>
              <Bg id={`h${k}`} from={g[0]} to={g[1]} mark markColor="rgba(255,255,255,.09)" markSize={170} />
              <View style={st.heroTop}>
                <BrandIcon k={k} inverse size={44} />
                <Pressable
                  hitSlop={8}
                  style={st.plus}
                  onPress={() => {
                    nav.module(k);
                    k === 'text' ? newTextDoc() : k === 'sheets' ? newSheetFile() : k === 'slides' ? newSlidesFile() : newNote();
                  }}
                >
                  <Plus size={18} color="#fff" strokeWidth={2.6} />
                </Pressable>
              </View>
              <T style={st.tileTitle}>{M.name}</T>
              <T style={st.tileSub}>{({ text: 'Zmluvy, ponuky, listy', sheets: 'Rozpočty, výkazy, grafy', slides: 'Prezentácie pre klientov', notes: 'Poznámky, zoznamy, diktafón' } as const)[k]}</T>
              <View style={st.tileFoot}>
                <T style={{ color: '#fff', fontFamily: F.b, fontSize: 12.5 }}>
                  {k === 'text' ? plural(counts.text, 'dokument', 'dokumenty', 'dokumentov') : k === 'sheets' ? plural(counts.sheets, 'tabuľka', 'tabuľky', 'tabuliek') : k === 'slides' ? plural(counts.slides, 'prezentácia', 'prezentácie', 'prezentácií') : plural(counts.notes, 'poznámka', 'poznámky', 'poznámok')}
                </T>
                <ArrowUpRight size={16} color="#fff" strokeWidth={2.4} />
              </View>
            </Pressable>
          );
        })}
      </View>
      ))}

      {/* PDF */}
      <Pressable onPress={() => nav.module('pdf')} style={({ pressed }) => [st.wide, pressed && st.pressed]}>
        <Bg id="hpdf" from="#F25557" to="#B81E24" mark markColor="rgba(255,255,255,.09)" markSize={170} />
        <BrandIcon k="pdf" inverse size={50} />
        <View style={{ flex: 1 }}>
          <T style={[st.tileTitle, { marginTop: 0 }]}>PDF</T>
          <T style={st.tileSub}>Čítaj, vytváraj a upravuj PDF – text, podpis, poznámky</T>
          <T style={{ color: '#fff', fontFamily: F.b, fontSize: 12.5, marginTop: 8 }}>{plural(counts.pdf, 'súbor', 'súbory', 'súborov')}</T>
        </View>
        <Pressable hitSlop={8} style={st.plus} onPress={() => { nav.module('pdf'); openPdfFlow(); }}>
          <Plus size={18} color="#fff" strokeWidth={2.6} />
        </Pressable>
      </Pressable>

      {/* Rýchle akcie */}
      <T style={st.sec}>Rýchle akcie</T>
      <View style={st.quick}>
        {quick.map((q) => {
          const M = MODULES[q.m];
          return (
            <Pressable key={q.label} onPress={q.on} style={({ pressed }) => [st.q, pressed && { opacity: 0.7 }]}>
              <View style={[st.qIc, { backgroundColor: M.soft }]}>
                <q.Icon size={22} color={q.m === 'scan' ? '#141414' : M.color} strokeWidth={2} />
              </View>
              <T style={st.qT} numberOfLines={2}>
                {q.label}
              </T>
            </Pressable>
          );
        })}
      </View>

      {/* Naposledy */}
      {recent.length > 0 && (
        <>
          <View style={st.secRow}>
            <T style={[st.sec, { paddingHorizontal: 0, paddingBottom: 0, paddingTop: 0 }]}>Pokračuj kde si skončil</T>
            <Pressable hitSlop={8} onPress={() => nav.tab('files')}>
              <T style={{ fontFamily: F.b, fontSize: 13, color: C.ink2 }}>Všetko</T>
            </Pressable>
          </View>
          <View style={st.list}>
            {recent.map((r, i) => (
              <Pressable key={i} onPress={r.open} style={({ pressed }) => [st.rrow, i > 0 && st.sep, pressed && { backgroundColor: C.soft }]}>
                <ModLogo m={r.m} size={40} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.b, fontSize: 14.5 }} numberOfLines={1}>
                    {r.name}
                  </T>
                  <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }} numberOfLines={1}>
                    {formatDate(r.t)} · {r.meta}
                  </T>
                </View>
                <ChevronRight size={18} color="#B6BBC4" strokeWidth={2.2} />
              </Pressable>
            ))}
          </View>
        </>
      )}
      <T style={st.credit}>Developed by Matúš Bereš</T>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 14 },
  hello: { fontFamily: F.m, fontSize: 13, color: C.mute },
  nm: { fontFamily: F.bl, fontSize: 23, letterSpacing: -0.5, marginTop: -1 },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 18, marginBottom: 18, height: 48, borderRadius: 16, paddingHorizontal: 15, backgroundColor: C.soft },
  pressed: { transform: [{ scale: 0.985 }] },
  hero: { marginHorizontal: 20, borderRadius: 28, padding: 20, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chipDark: { backgroundColor: 'rgba(255,255,255,.55)', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20 },
  heroTitle: { fontFamily: F.bl, fontSize: 26, letterSpacing: -0.6, color: '#141414', marginTop: 16 },
  heroSub: { fontSize: 14, lineHeight: 20, color: 'rgba(20,20,20,.72)', marginTop: 4, maxWidth: 290 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#141414', paddingHorizontal: 18, height: 46, borderRadius: 23 },
  ctaGhost: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,.55)', paddingHorizontal: 16, height: 46, borderRadius: 23 },
  duo: { flexDirection: 'row', gap: 12, marginHorizontal: 20, marginTop: 12 },
  tile: { flex: 1, borderRadius: 26, padding: 16, overflow: 'hidden', minHeight: 196 },
  wide: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 20, marginTop: 12, borderRadius: 26, padding: 16, overflow: 'hidden' },
  plus: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,.2)', alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontFamily: F.bl, fontSize: 22, letterSpacing: -0.4, color: '#fff', marginTop: 14 },
  tileSub: { fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,.82)', marginTop: 3 },
  tileFoot: { marginTop: 'auto', paddingTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sec: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12, fontSize: 17, fontFamily: F.xb, letterSpacing: -0.2 },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12 },
  quick: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  q: { flex: 1, alignItems: 'center', gap: 8 },
  qIc: { width: '100%', aspectRatio: 1, maxHeight: 74, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  qT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', color: C.ink2, lineHeight: 15 },
  list: { marginHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  rrow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  sep: { borderTopWidth: 1, borderTopColor: C.line },
  credit: { textAlign: 'center', color: '#B6BBC4', fontSize: 11.5, fontFamily: F.m, marginTop: 26 },
});
