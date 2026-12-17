import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Sheet as SheetIc, Sigma, Filter, ChartColumn, FileSpreadsheet } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { ModuleHeader } from '../components/modui';
import { MODULES } from '../modules';

const M = MODULES.sheets;

/** SKENKO Sheets – modul sa dokončuje, zatiaľ ukazuje čo príde. */
export default function SheetsHome() {
  const items: [typeof Sigma, string, string][] = [
    [Sigma, 'Vzorce', 'stovky funkcií – SUM, IF, XLOOKUP, SUMIFS…'],
    [FileSpreadsheet, 'Formát buniek', 'mena, percentá, dátumy, ohraničenie, výplň'],
    [Filter, 'Údaje', 'zoradenie, filter, overenie, podmienené formátovanie'],
    [ChartColumn, 'Grafy', 'stĺpcový, čiarový, koláčový a ďalšie'],
  ];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
      <ModuleHeader m="sheets" />
      <View style={st.hero}>
        <View style={st.logo}>
          <SheetIc size={40} color="#fff" strokeWidth={1.8} />
        </View>
        <T style={st.title}>SKENKO Sheets sa pripravuje</T>
        <T style={st.sub}>Tabuľkový modul príde v najbližšej aktualizácii. Bude otvárať a ukladať súbory .xlsx.</T>
      </View>
      {items.map(([Ic, t, s]) => (
        <View key={t} style={st.row}>
          <View style={st.ic}>
            <Ic size={22} color={M.color} strokeWidth={1.9} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.b, fontSize: 15 }}>{t}</T>
            <T style={{ color: C.mute, fontSize: 12.5, marginTop: 2 }}>{s}</T>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', padding: 26, margin: 20, borderRadius: 22, backgroundColor: M.soft },
  logo: { width: 76, height: 76, borderRadius: 22, backgroundColor: M.color, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.xb, fontSize: 19, marginTop: 14, textAlign: 'center' },
  sub: { color: C.ink2, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', marginHorizontal: 20, marginBottom: 9, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12 },
  ic: { width: 42, height: 42, borderRadius: 11, backgroundColor: M.soft, alignItems: 'center', justifyContent: 'center' },
});
