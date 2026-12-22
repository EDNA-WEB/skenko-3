import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ChevronRight, FileDown, MoreVertical, Plus } from 'lucide-react-native';
import { C, F } from '../theme';
import { Empty, T } from './ui';
import { ModuleHeader } from './modui';
import { BrandIcon, FRAME } from '../brand/Logo';
import { MODULES } from '../modules';

export type OHTemplate = { key: string; name: string; desc: string; colors?: [string, string] };
export type OHFile = { id: string; name: string; meta: string; preview?: string };

const GRAD = { text: ['#4A86F2', '#1F52C7'], sheets: ['#2AA565', '#106B3A'], slides: ['#FF9A3D', '#D4590A'] } as const;

/** Spoločná úvodná obrazovka pre SKENKO Text, Sheets a Slides. */
export function OfficeHome(p: {
  m: 'text' | 'sheets' | 'slides';
  title: string;
  sub: string;
  newLabel: string;
  importLabel: string;
  templates: OHTemplate[];
  files: OHFile[];
  listTitle: string;
  emptyText: string;
  onNew: (tpl: string) => void;
  onImport: () => void;
  onOpen: (id: string) => void;
  onMenu: (id: string) => void;
}) {
  const M = MODULES[p.m];
  const g = GRAD[p.m];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      <ModuleHeader m={p.m} />

      <View style={st.hero}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={`oh${p.m}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={g[0]} />
                <Stop offset="1" stopColor={g[1]} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#oh${p.m})`} />
          </Svg>
          <View style={{ position: 'absolute', right: -60, bottom: -70 }}>
            <Svg width={210} height={210} viewBox="0 0 100 100">
              <Path d={FRAME} stroke="rgba(255,255,255,.09)" strokeWidth={7.5} strokeLinecap="round" fill="none" />
            </Svg>
          </View>
        </View>
        <BrandIcon k={p.m} inverse size={48} />
        <T style={st.heroT}>{p.title}</T>
        <T style={st.heroS}>{p.sub}</T>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Pressable onPress={() => p.onNew('blank')} style={({ pressed }) => [st.cta, pressed && { opacity: 0.85 }]}>
            <Plus size={18} color={M.color} strokeWidth={2.6} />
            <T style={{ color: M.color, fontFamily: F.b, fontSize: 14.5 }}>{p.newLabel}</T>
          </Pressable>
          <Pressable onPress={p.onImport} style={({ pressed }) => [st.ghost, pressed && { opacity: 0.85 }]}>
            <FileDown size={17} color="#fff" strokeWidth={2.2} />
            <T style={{ color: '#fff', fontFamily: F.b, fontSize: 14 }}>{p.importLabel}</T>
          </Pressable>
        </View>
      </View>

      <T style={st.sec}>Šablóny</T>
      <View style={st.grid}>
        {p.templates.map((t) => (
          <Pressable key={t.key} onPress={() => p.onNew(t.key)} style={({ pressed }) => [st.tpl, pressed && { opacity: 0.75 }]}>
            <View style={[st.tplPrev, { backgroundColor: M.soft }]}>
              {p.m === 'text' ? <MiniPage accent={M.color} /> : p.m === 'slides' ? <MiniSlide accent={t.colors?.[1] ?? M.color} bg={t.colors?.[0]} /> : <MiniGrid accent={M.color} />}
            </View>
            <T style={st.tplT} numberOfLines={1}>
              {t.name}
            </T>
            <T style={st.tplS} numberOfLines={1}>
              {t.desc}
            </T>
          </Pressable>
        ))}
      </View>

      <View style={st.secRow}>
        <T style={[st.sec, { padding: 0 }]}>{p.listTitle}</T>
        {p.files.length > 0 && <T style={{ fontFamily: F.b, fontSize: 13, color: C.mute }}>{p.files.length}</T>}
      </View>
      {p.files.length === 0 ? (
        <Empty icon={<BrandIcon k={p.m} size={40} />} title="Zatiaľ prázdne" text={p.emptyText} bg={M.soft} />
      ) : (
        <View style={st.list}>
          {p.files.map((f, i) => (
            <Pressable key={f.id} onPress={() => p.onOpen(f.id)} style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { backgroundColor: C.soft }]}>
              <View style={st.thumb}>{p.m === 'text' ? <MiniPage accent={M.color} small /> : p.m === 'slides' ? <MiniSlide accent={M.color} small /> : <MiniGrid accent={M.color} small />}</View>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 15 }} numberOfLines={1}>
                  {f.name}
                </T>
                <T style={{ fontSize: 12.5, color: C.mute, marginTop: 2 }} numberOfLines={1}>
                  {f.meta}
                </T>
                {!!f.preview && (
                  <T style={{ fontSize: 12, color: C.ink2, marginTop: 3 }} numberOfLines={1}>
                    {f.preview}
                  </T>
                )}
              </View>
              <Pressable hitSlop={12} onPress={() => p.onMenu(f.id)}>
                <MoreVertical size={20} color={C.mute} strokeWidth={2.4} />
              </Pressable>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function MiniPage({ accent, small }: { accent: string; small?: boolean }) {
  const w = small ? 34 : 64;
  return (
    <View style={{ width: w, height: w * 1.3, backgroundColor: '#fff', borderRadius: 3, padding: small ? 4 : 7, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3 }}>
      <View style={{ height: small ? 2.5 : 4, width: '45%', backgroundColor: accent, borderRadius: 2, marginBottom: small ? 3 : 6 }} />
      {[1, 0.85, 1, 0.6, 1, 0.9, 0.7].slice(0, small ? 5 : 7).map((x, i) => (
        <View key={i} style={{ height: small ? 1.6 : 2.6, width: `${x * 100}%`, backgroundColor: '#D3D7DE', borderRadius: 2, marginBottom: small ? 2.4 : 4 }} />
      ))}
    </View>
  );
}

function MiniGrid({ accent, small }: { accent: string; small?: boolean }) {
  const w = small ? 36 : 74;
  const rows = small ? 4 : 5;
  return (
    <View style={{ width: w, backgroundColor: '#fff', borderRadius: 3, padding: small ? 3 : 5, gap: small ? 2 : 3, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3 }}>
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: small ? 2 : 3 }}>
          {[0, 1, 2].map((c) => (
            <View key={c} style={{ flex: c === 0 ? 1.6 : 1, height: small ? 5 : 8, borderRadius: 1.5, backgroundColor: r === 0 ? accent : c === 2 && r === rows - 1 ? '#BFE5CC' : '#E6E9ED' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { marginHorizontal: 20, marginTop: 4, borderRadius: 28, padding: 20, overflow: 'hidden' },
  heroT: { fontFamily: F.bl, fontSize: 25, letterSpacing: -0.5, color: '#fff', marginTop: 14 },
  heroS: { fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,.85)', marginTop: 4, maxWidth: 300 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#fff', paddingHorizontal: 16, height: 46, borderRadius: 23 },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,.18)', paddingHorizontal: 15, height: 46, borderRadius: 23 },
  sec: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12, fontSize: 17, fontFamily: F.xb, letterSpacing: -0.2 },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 26, paddingBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 },
  tpl: { width: '47.8%', borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 10, backgroundColor: C.card },
  tplPrev: { height: 112, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tplT: { fontFamily: F.b, fontSize: 14, marginTop: 9, paddingHorizontal: 2 },
  tplS: { fontSize: 11.5, color: C.mute, marginTop: 1, paddingHorizontal: 2 },
  list: { marginHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11 },
  sep: { borderTopWidth: 1, borderTopColor: C.line },
  thumb: { width: 46, height: 52, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});

function MiniSlide({ accent, small, bg = '#1F3460' }: { accent: string; small?: boolean; bg?: string }) {
  const w = small ? 40 : 84;
  return (
    <View style={{ width: w, height: (w * 9) / 16, backgroundColor: bg, borderRadius: 3, padding: small ? 4 : 8, justifyContent: 'center', overflow: 'hidden', elevation: 1 }}>
      <View style={{ position: 'absolute', right: -w * 0.15, top: -w * 0.2, width: w * 0.5, height: w * 0.5, borderRadius: w, backgroundColor: accent }} />
      <View style={{ height: small ? 1.5 : 3, width: '22%', backgroundColor: accent, borderRadius: 2, marginBottom: small ? 2 : 4 }} />
      <View style={{ height: small ? 3 : 6, width: '60%', backgroundColor: '#fff', borderRadius: 2, marginBottom: small ? 2 : 4 }} />
      <View style={{ height: small ? 1.5 : 3, width: '40%', backgroundColor: '#9AA6C2', borderRadius: 2 }} />
    </View>
  );
}
