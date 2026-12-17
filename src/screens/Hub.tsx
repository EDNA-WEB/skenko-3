import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ChevronRight, ScanLine } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { ModLogo } from '../components/modui';
import { MODULES, MODULE_ORDER, ModuleKey } from '../modules';
import { formatDate, useStore } from '../store';
import { useOffice } from '../files';
import { nav } from '../nav';

type Recent = { m: ModuleKey; name: string; t: number; open: () => void };

export default function Hub() {
  const scans = useStore();
  const office = useOffice();
  const counts: Record<ModuleKey, number> = {
    scan: scans.length,
    text: office.filter((f) => f.kind === 'text').length,
    sheets: office.filter((f) => f.kind === 'sheets').length,
  };
  const last: Record<ModuleKey, number> = {
    scan: Math.max(0, ...scans.map((d) => d.updated)),
    text: Math.max(0, ...office.filter((f) => f.kind === 'text').map((f) => f.updated)),
    sheets: Math.max(0, ...office.filter((f) => f.kind === 'sheets').map((f) => f.updated)),
  };
  const recent: Recent[] = [
    ...scans.map((d) => ({ m: 'scan' as const, name: d.name, t: d.updated, open: () => { nav.module('scan'); nav.push({ name: 'editor', id: d.id }); } })),
    ...office.map((f) => ({
      m: f.kind,
      name: f.name,
      t: f.updated,
      open: () => {
        nav.module(f.kind);
        nav.push(f.kind === 'text' ? { name: 'textEditor', id: f.id } : { name: 'sheetEditor', id: f.id });
      },
    })),
  ]
    .sort((a, b) => b.t - a.t)
    .slice(0, 5);

  const countLabel = (m: ModuleKey, n: number) => {
    if (m === 'sheets') return n === 1 ? '1 tabuľka' : n >= 2 && n <= 4 ? `${n} tabuľky` : `${n} tabuliek`;
    return n === 1 ? '1 dokument' : n >= 2 && n <= 4 ? `${n} dokumenty` : `${n} dokumentov`;
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
      <View style={st.top}>
        <View style={st.lg}>
          <ScanLine size={25} color={C.ink} strokeWidth={2} />
        </View>
        <View>
          <T style={st.nm}>
            SKENKO <T style={[st.nm, { color: C.y }]}>3</T>
          </T>
          <T style={{ fontFamily: F.m, fontSize: 12.5, color: C.mute }}>Kancelária vo vrecku</T>
        </View>
      </View>
      <T style={st.pick}>Vyber si modul</T>
      {MODULE_ORDER.map((k) => {
        const M = MODULES[k];
        return (
          <Pressable key={k} onPress={() => nav.module(k)} style={({ pressed }) => [st.card, { backgroundColor: M.soft + '88' }, pressed && { transform: [{ scale: 0.985 }] }]}>
            <View style={st.ctop}>
              <ModLogo m={k} size={58} />
              <View style={{ flex: 1 }}>
                <T style={st.cname}>
                  SKENKO <T style={[st.cname, { color: k === 'scan' ? M.dark : M.color }]}>{M.name}</T>
                </T>
                <T style={{ color: C.mute, fontSize: 12.5, lineHeight: 17, marginTop: 2 }}>{M.desc}</T>
              </View>
              <View style={[st.go, { backgroundColor: M.color }]}>
                <ChevronRight size={20} color={M.fg} strokeWidth={2.4} />
              </View>
            </View>
            <View style={st.cbot}>
              <T style={st.cbotT}>
                {countLabel(k, counts[k])}
                {last[k] ? `  ·  naposledy ${formatDate(last[k]).toLowerCase()}` : '  ·  zatiaľ prázdne'}
              </T>
            </View>
          </Pressable>
        );
      })}

      {recent.length > 0 && (
        <>
          <T style={[st.pick, { marginTop: 10 }]}>Naposledy otvorené</T>
          {recent.map((r, i) => (
            <Pressable key={i} onPress={r.open} style={({ pressed }) => [st.rrow, pressed && { opacity: 0.7 }]}>
              <ModLogo m={r.m} size={36} />
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.b, fontSize: 14 }} numberOfLines={1}>
                  {r.name}
                </T>
                <T style={{ fontSize: 12, color: C.mute }}>
                  {MODULES[r.m].name} · {formatDate(r.t)}
                </T>
              </View>
              <ChevronRight size={16} color="#B6BBC4" strokeWidth={2} />
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  lg: { width: 40, height: 40, borderRadius: 11, backgroundColor: C.y, alignItems: 'center', justifyContent: 'center' },
  nm: { fontFamily: F.xb, fontSize: 21, letterSpacing: -0.3 },
  pick: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10, fontSize: 12.5, fontFamily: F.b, color: C.mute, textTransform: 'uppercase', letterSpacing: 0.8 },
  card: { marginHorizontal: 20, marginBottom: 12, borderWidth: 1, borderColor: C.line, borderRadius: 20, padding: 14 },
  ctop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cname: { fontFamily: F.bl, fontSize: 19, letterSpacing: -0.3 },
  go: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cbot: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: C.line },
  cbotT: { fontFamily: F.sb, fontSize: 12, color: C.ink2 },
  rrow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, padding: 10, borderRadius: 12, backgroundColor: C.soft },
});
