import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { C, F } from '../theme';
import { T } from './ui';
import { tr } from '../i18n';

type Req = { name: string; wrong: boolean; resolve: (v: string | null) => void };
let show: ((r: Req) => void) | null = null;

/** Opýta sa na heslo k PDF. Vráti heslo alebo null, ak používateľ zruší. */
export function askPassword(name: string, wrong = false): Promise<string | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ name, wrong, resolve });
  });
}

export default function PasswordPrompt() {
  const [req, setReq] = useState<Req | null>(null);
  const [pw, setPw] = useState('');
  useEffect(() => {
    show = (r) => {
      setPw('');
      setReq(r);
    };
    return () => {
      show = null;
    };
  }, []);
  const done = (v: string | null) => {
    req?.resolve(v);
    setReq(null);
  };
  return (
    <Modal visible={!!req} transparent animationType="fade" onRequestClose={() => done(null)}>
      <View style={s.back}>
        <View style={[s.card, { backgroundColor: C.card }]}>
          <T style={s.h}>PDF je chránené heslom</T>
          <T style={{ color: req?.wrong ? C.red : C.ink2, marginTop: 6, lineHeight: 20 }}>
            {req?.wrong ? tr('Nesprávne heslo. Skús znova.') : `${tr('Zadaj heslo k súboru')} „${req?.name ?? ''}“.`}
          </T>
          <TextInput
            value={pw}
            onChangeText={setPw}
            secureTextEntry
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => done(pw)}
            placeholder={tr('Heslo')}
            placeholderTextColor={C.mute}
            style={[s.inp, { color: C.ink, borderColor: C.line, backgroundColor: C.soft }]}
          />
          <T style={{ color: C.mute, fontSize: 12.5, marginTop: 8, lineHeight: 18 }}>SKENKO si uloží odomknutú kópiu, aby si ju mohol upravovať.</T>
          <View style={s.row}>
            <Pressable onPress={() => done(null)} style={[s.btn, { backgroundColor: C.soft }]}>
              <T style={{ fontFamily: F.b }}>Zrušiť</T>
            </Pressable>
            <Pressable onPress={() => done(pw)} style={[s.btn, { backgroundColor: '#E5383B' }]}>
              <T style={{ fontFamily: F.b, color: '#fff' }}>Otvoriť</T>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,.45)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 22, padding: 20 },
  h: { fontFamily: F.xb, fontSize: 18 },
  inp: { height: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 16, marginTop: 14 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
  btn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
