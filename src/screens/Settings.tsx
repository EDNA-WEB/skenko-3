import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { ScanLine } from 'lucide-react-native';
import Constants from 'expo-constants';
import { C, F } from '../theme';
import { T } from '../components/ui';
import { deleteAll, formatSize, setSettings, useSettings, useStore } from '../store';
import { deleteAllOffice, useOffice } from '../files';

export default function Settings() {
  const s = useSettings();
  const docs = useStore();
  const office = useOffice();
  const total = docs.reduce((a, d) => a + d.size, 0) + office.reduce((a, f) => a + f.size, 0);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 }}>
        <T style={{ fontFamily: F.xb, fontSize: 26, letterSpacing: -0.4 }}>Nastavenia</T>
      </View>

      <T style={st.lab}>SKENKO Scan – rozpoznávanie textu</T>
      <Row
        t="Rozpoznať text automaticky"
        s="Po každom skenovaní sa text prečíta sám (offline, v telefóne)."
        right={<Switch value={s.autoOcr} onValueChange={(v) => setSettings({ autoOcr: v })} trackColor={{ true: C.y, false: '#D5D8DD' }} thumbColor="#fff" />}
      />
      <Row
        t="Hľadateľné PDF"
        s="Do PDF sa vloží neviditeľný text, takže sa dá vyhľadávať a kopírovať aj v iných appkách."
        right={<Switch value={s.textLayer} onValueChange={(v) => setSettings({ textLayer: v })} trackColor={{ true: C.y, false: '#D5D8DD' }} thumbColor="#fff" />}
      />

      <T style={st.lab}>Úložisko</T>
      <Row t="Dokumenty v telefóne" s={`${docs.filter((d) => d.kind === 'scan').length} skenov · ${docs.filter((d) => d.kind !== 'scan').length} PDF · ${office.filter((f) => f.kind === 'text').length} dokumentov · ${office.filter((f) => f.kind === 'sheets').length} tabuliek · ${formatSize(total)}`} />
      <Pressable
        onPress={() =>
          Alert.alert('Zmazať všetky súbory?', 'Zmažú sa skeny, dokumenty aj tabuľky. Táto akcia sa nedá vrátiť.', [
            { text: 'Nie' },
            { text: 'Zmazať všetko', style: 'destructive', onPress: () => { deleteAll(); deleteAllOffice(); } },
          ])
        }
      >
        <Row t="Zmazať všetky súbory" danger />
      </Pressable>

      <View style={st.about}>
        <View style={st.lg}>
          <ScanLine size={30} color={C.y} strokeWidth={2} />
        </View>
        <T style={{ fontFamily: F.xb, fontSize: 20, marginTop: 12 }}>
          SKENKO <T style={{ fontFamily: F.xb, fontSize: 20, color: C.yd }}>3</T>
        </T>
        <T style={{ color: C.mute, marginTop: 4 }}>Verzia {Constants.expoConfig?.version ?? '1.0.0'}</T>
        <T style={{ color: C.mute, marginTop: 14, fontFamily: F.sb }}>Developed by Matúš Bereš</T>
        <T style={{ color: C.mute, marginTop: 6, fontSize: 12, textAlign: 'center' }}>
          Scan · Text · Sheets{'\n'}Bez registrácie a bez reklám. Všetko ostáva iba v tvojom telefóne.
        </T>
      </View>
    </ScrollView>
  );
}

function Row({ t, s, right, danger }: { t: string; s?: string; right?: React.ReactNode; danger?: boolean }) {
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.sb, fontSize: 15, color: danger ? C.red : C.ink }}>{t}</T>
        {!!s && <T style={{ color: C.mute, fontSize: 12.5, marginTop: 3, lineHeight: 17 }}>{s}</T>}
      </View>
      {right}
    </View>
  );
}

const st = StyleSheet.create({
  lab: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8, fontSize: 12, fontFamily: F.b, color: C.mute, textTransform: 'uppercase', letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  about: { alignItems: 'center', marginTop: 28, paddingHorizontal: 30 },
  lg: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
});
