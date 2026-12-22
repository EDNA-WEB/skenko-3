import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Search, Settings, ScanText, Sheet, IdCard, Presentation, Layers, Signature, BookOpen, LayoutGrid, Languages, SquareUser, ClipboardCheck, Images, FileInput, Smartphone, Camera } from 'lucide-react-native';
import { C, F, isDark } from '../theme';
import { T } from '../components/ui';
import { BrandIcon } from '../brand/Logo';
import { formatDate, pagesLabel, useStore } from '../store';
import * as DocumentPicker from 'expo-document-picker';
import { nav } from '../nav';
import { ScanMode, runScan } from '../scanTools';
import { openIncoming } from '../incoming';
import { tr } from '../i18n';

/** Vstupná obrazovka skenovania – rýchly sken, prevody a špeciálne režimy. */
function Grad({ a, b, id }: { a: string; b: string; id: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

export default function ScanHub() {
  const docs = useStore()
    .filter((d) => d.kind === 'scan')
    .sort((a, b) => b.updated - a.updated)
    .slice(0, 4);
  const D = isDark;
  const m = (k: ScanMode) => () => runScan(k);
  const tiles: { l: string; I: any; c: string; on: () => void }[] = [
    { l: 'Preklad obrázka', I: Languages, c: '#2F6FE4', on: m('translate') },
    { l: 'Rozpoznať text', I: ScanText, c: '#E8B400', on: m('text') },
    { l: 'Na Excel', I: Sheet, c: '#1D9A5B', on: m('excel') },
    { l: 'Sken dokladov', I: IdCard, c: '#8B5CF6', on: m('id') },
    { l: 'Tabuľa a prezentácia', I: Presentation, c: '#F2762E', on: m('board') },
    { l: 'Viac strán naraz', I: Layers, c: '#6366F1', on: m('multi') },
    { l: 'Podpísať sken', I: Signature, c: '#E5383B', on: m('sign') },
    { l: 'Kniha', I: BookOpen, c: '#0EA5A4', on: m('book') },
    { l: 'Fotka na doklad', I: SquareUser, c: '#D9468F', on: () => nav.push({ name: 'idPhoto' }) },
    { l: 'Sken testov', I: ClipboardCheck, c: '#1D9A5B', on: () => nav.push({ name: 'testScan' }) },
    { l: 'Viac', I: LayoutGrid, c: D ? '#C9CCD1' : '#4B5058', on: () => nav.tab('tools') },
  ];
  const fromFiles = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/plain'],
      copyToCacheDirectory: true,
    });
    if (r.canceled || !r.assets[0]) return;
    openIncoming(r.assets[0].uri, r.assets[0].name, true);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <BrandIcon k="scan" size={42} />
          <Pressable onPress={() => nav.tab('search')} style={[s.search, { backgroundColor: C.soft, borderColor: C.line }]}>
            <Search size={19} color={C.mute} strokeWidth={2.2} />
            <T style={{ flex: 1, color: C.mute, fontSize: 15 }} numberOfLines={1}>
              Hľadať v skenoch
            </T>
          </Pressable>
          <Pressable onPress={() => nav.tab('settings')} style={[s.round, { backgroundColor: C.soft, borderColor: C.line }]}>
            <Settings size={20} color={C.ink} strokeWidth={2} />
          </Pressable>
        </View>

        {/* hlavné karty */}
        <View style={s.hero}>
          <Pressable onPress={m('quick')} style={({ pressed }) => [s.big, pressed && { opacity: 0.9 }, { borderColor: D ? '#4A4020' : '#F5E3A0' }]}>
            <Grad id="gq" a={D ? '#3A3215' : '#FFF4C7'} b={D ? '#2A2614' : '#FFE27A'} />
            <T style={[s.cardT, { color: C.ink }]}>Rýchle skenovanie</T>
            <T style={[s.cardS, { color: C.ink2 }]}>Okraje nájde sama</T>
            <View style={s.bigArt}>
              <View style={[s.paper, { transform: [{ rotate: '-8deg' }], left: 18, opacity: 0.55 }]} />
              <View style={[s.paper, { transform: [{ rotate: '5deg' }], left: 46 }]}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <View key={i} style={{ height: 5, borderRadius: 3, backgroundColor: '#E3E5E9', marginTop: 9, width: i === 0 ? '55%' : i === 4 ? '40%' : '85%' }} />
                ))}
              </View>
              <View style={s.camBtn}>
                <Camera size={24} color="#111" strokeWidth={2.3} />
              </View>
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 12 }}>
            {[
              { t: 'Na PDF', sub: 'sken → PDF', k: 'pdf' as const, on: m('pdf'), a: D ? '#3A1F21' : '#FFE3E3', b: D ? '#2B1A1B' : '#FFC9C9', bc: D ? '#4C2A2C' : '#FBD0D0' },
              { t: 'Na Word', sub: 'sken → text', k: 'text' as const, on: m('word'), a: D ? '#1D2840' : '#E1ECFF', b: D ? '#18203A' : '#C7DAFF', bc: D ? '#2A3A5C' : '#CCDDFB' },
            ].map((c) => (
              <Pressable key={c.t} onPress={c.on} style={({ pressed }) => [s.small, { borderColor: c.bc }, pressed && { opacity: 0.9 }]}>
                <Grad id={'g' + c.k} a={c.a} b={c.b} />
                <View>
                  <T style={[s.cardT, { color: C.ink, fontSize: 19 }]}>{c.t}</T>
                  <T style={[s.cardS, { color: C.ink2 }]}>{c.sub}</T>
                </View>
                <View style={{ position: 'absolute', right: -8, bottom: -8, transform: [{ rotate: '-10deg' }], opacity: 0.95 }}>
                  <BrandIcon k={c.k} size={62} radius={0.3} />
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* režimy */}
        <View style={[s.grid, { backgroundColor: C.card, borderColor: C.line }]}>
          {tiles.map((t) => (
            <Pressable key={t.l} onPress={t.on} style={({ pressed }) => [s.tile, pressed && { opacity: 0.6 }]}>
              <View style={[s.tIc, { backgroundColor: t.c + (D ? '2B' : '1C') }]}>
                <t.I size={24} color={t.c} strokeWidth={2.1} />
              </View>
              <T style={[s.tT, { color: C.ink2 }]} numberOfLines={2}>
                {t.l}
              </T>
            </Pressable>
          ))}
        </View>

        <View style={[s.from, { backgroundColor: C.card, borderColor: C.line }]}>
          {[
            ['Z fotiek', Images, m('gallery')],
            ['Zo súborov', FileInput, fromFiles],
          ].map(([l, I, on]: any, i) => (
            <Pressable key={l} onPress={on} style={({ pressed }) => [s.fromB, i === 1 && { borderLeftWidth: 1, borderLeftColor: C.line }, pressed && { opacity: 0.6 }]}>
              <I size={21} color={C.ink} strokeWidth={2} />
              <T style={{ fontFamily: F.b, fontSize: 15 }}>{l}</T>
            </Pressable>
          ))}
        </View>

        <View style={s.recHead}>
          <T style={{ fontFamily: F.xb, fontSize: 19 }}>Nedávne skeny</T>
          <Pressable onPress={() => nav.tab('files')}>
            <T style={{ fontFamily: F.b, fontSize: 14, color: D ? C.y : '#B88A00' }}>Všetky</T>
          </Pressable>
        </View>
        {docs.map((d) => (
          <Pressable key={d.id} onPress={() => nav.push({ name: 'editor', id: d.id })} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.soft }]}>
            <BrandIcon k="scan" size={44} radius={0.28} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.sb, fontSize: 15.5 }} numberOfLines={1}>
                {d.name}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <Smartphone size={12} color={C.mute} />
                <T style={{ fontSize: 12.5, color: C.mute }} numberOfLines={1}>
                  {[formatDate(d.updated), pagesLabel(d.pages.length), d.ocr === 'done' ? 'text rozpoznaný' : ''].filter(Boolean).join(' · ')}
                </T>
              </View>
            </View>
          </Pressable>
        ))}
        {!docs.length && <T style={{ color: C.mute, paddingHorizontal: 20, paddingTop: 6 }}>Zatiaľ žiadne skeny.</T>}
        <T style={{ textAlign: 'center', color: C.mute, fontSize: 12.5, marginTop: 14, paddingHorizontal: 30 }}>Bez prihlásenia – všetky skeny vidíš hneď, ostávajú v tvojom telefóne.</T>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  search: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 15 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: 18, height: 232 },
  big: { flex: 1.08, borderRadius: 24, overflow: 'hidden', padding: 16, borderWidth: 1 },
  small: { flex: 1, borderRadius: 22, overflow: 'hidden', padding: 15, borderWidth: 1 },
  cardT: { fontFamily: F.xb, fontSize: 20, letterSpacing: -0.3 },
  cardS: { fontSize: 12.5, marginTop: 2, fontFamily: F.m },
  bigArt: { flex: 1, marginTop: 8 },
  paper: { position: 'absolute', top: 14, width: 92, height: 118, borderRadius: 10, backgroundColor: '#fff', padding: 10, elevation: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8 },
  camBtn: { position: 'absolute', right: 0, bottom: 0, width: 52, height: 52, borderRadius: 18, backgroundColor: '#FFCC1A', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 16, marginTop: 14, borderRadius: 24, borderWidth: 1, paddingVertical: 10 },
  tile: { width: '25%', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 4 },
  tIc: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tT: { fontFamily: F.sb, fontSize: 12, textAlign: 'center', lineHeight: 15 },
  from: { flexDirection: 'row', marginHorizontal: 16, marginTop: 12, borderRadius: 20, borderWidth: 1, height: 62 },
  fromB: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  recHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 20, marginTop: 24, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
});
