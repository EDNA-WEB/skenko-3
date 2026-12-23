import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../theme';
import { T } from '../components/ui';
import { BrandIcon } from '../brand/Logo';
import { LANG } from '../i18n';

const Y = '#FFCC1A';
const IMG = LANG !== 'sk'
  ? [require('../../assets/onboarding/en-scan.jpg'), require('../../assets/onboarding/en-sheets.jpg'), require('../../assets/onboarding/en-pdf.jpg')]
  : [require('../../assets/onboarding/sk-scan.jpg'), require('../../assets/onboarding/sk-sheets.jpg'), require('../../assets/onboarding/sk-pdf.jpg')];
const SLIDES = [
  { t: 'Papier do PDF za pár sekúnd', d: 'Odfoť doklad, SCANKO nájde okraje, narovná ho a prečíta každé slovo.' },
  { t: 'Píš a počítaj ako v kancelárii', d: 'Dokumenty s písmami a tabuľkami, výkazy so vzorcami a grafmi. Export do Wordu, Excelu a PDF.' },
  { t: 'Podpíš PDF jedným prstom', d: 'Otvor zmluvu z e-mailu, podpíš, vyplň formulár a pošli ďalej.' },
];

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const S = SLIDES[i];
  const phoneH = Math.max(260, Math.min(470, height - 430));
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#14151A', paddingTop: ins.top, paddingBottom: ins.bottom }]}>
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="ob" x1="0" y1="0" x2="0.6" y2="1">
              <Stop offset="0" stopColor="#24252B" />
              <Stop offset="0.55" stopColor="#17181C" />
              <Stop offset="1" stopColor="#2B2410" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#ob)" />
        </Svg>
      </View>
      <View style={s.top}>
        <BrandIcon k="suite" size={34} dark />
        <Pressable hitSlop={12} onPress={onDone}>
          <T style={s.skip}>Preskočiť</T>
        </Pressable>
      </View>
      <T style={s.title}>{S.t}</T>
      <T style={s.desc}>{S.d}</T>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
        <View style={[s.phone, { height: phoneH, width: phoneH * 0.502 }]}>
          <Image source={IMG[i]} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </View>
      </View>
      <View style={s.dots}>
        {[0, 1, 2].map((k) => (
          <View key={k} style={{ width: k === i ? 22 : 7, height: 7, borderRadius: 4, backgroundColor: k === i ? Y : 'rgba(255,255,255,.25)' }} />
        ))}
      </View>
      <View style={{ paddingHorizontal: 22, paddingBottom: 24, gap: 12 }}>
        <Pressable onPress={() => (i < 2 ? setI(i + 1) : onDone())} style={({ pressed }) => [s.cta, pressed && { opacity: 0.85 }]}>
          <T style={{ fontFamily: F.xb, fontSize: 17, color: '#111' }}>{i < 2 ? 'Ďalej' : 'Začať používať'}</T>
        </Pressable>
        <T style={s.foot}>Bez registrácie · Bez reklám · Zadarmo</T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 18 },
  skip: { color: 'rgba(255,255,255,.55)', fontFamily: F.b, fontSize: 15 },
  title: { color: '#fff', fontFamily: F.bl, fontSize: 30, letterSpacing: -0.6, textAlign: 'center', marginTop: 26, paddingHorizontal: 28, lineHeight: 36 },
  desc: { color: 'rgba(255,255,255,.62)', fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12, paddingHorizontal: 34 },
  phone: { borderRadius: 34, borderWidth: 7, borderColor: '#0B0B0D', overflow: 'hidden', backgroundColor: '#000', elevation: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7, marginVertical: 20 },
  cta: { height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: Y },
  foot: { color: 'rgba(255,255,255,.5)', textAlign: 'center', fontSize: 13 },
});
