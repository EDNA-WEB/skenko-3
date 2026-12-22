import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** Identita SKENKO – spoločný rám (rohy skenera) + vnútorný znak modulu. */
export type BrandKey = 'suite' | 'scan' | 'text' | 'sheets' | 'slides' | 'pdf' | 'notes' | 'cal';

export const BRAND: Record<BrandKey, { bg: [string, string]; fg: string; name: string }> = {
  suite: { bg: ['#FFD43B', '#FFC40C'], fg: '#141414', name: '3' },
  scan: { bg: ['#FFD43B', '#FFC40C'], fg: '#141414', name: 'Scan' },
  text: { bg: ['#4A86F2', '#2459D1'], fg: '#FFFFFF', name: 'Text' },
  sheets: { bg: ['#28A161', '#157240'], fg: '#FFFFFF', name: 'Sheets' },
  slides: { bg: ['#FF9A3D', '#D9600B'], fg: '#FFFFFF', name: 'Slides' },
  pdf: { bg: ['#F25557', '#C9252B'], fg: '#FFFFFF', name: 'PDF' },
  notes: { bg: ['#9468F2', '#5B34C4'], fg: '#FFFFFF', name: 'Notes' },
  cal: { bg: ['#22B8C4', '#0A7F8C'], fg: '#FFFFFF', name: 'Calendar' },
};

export const FRAME = 'M26 41V35a9 9 0 0 1 9-9h6M59 26h6a9 9 0 0 1 9 9v6M74 59v6a9 9 0 0 1-9 9h-6M41 74h-6a9 9 0 0 1-9-9v-6';

export function Glyph({ k, fg, dark }: { k: BrandKey; fg: string; dark?: boolean }) {
  switch (k) {
    case 'scan':
      return <Path d="M37 50h26" stroke={fg} strokeWidth={7} strokeLinecap="round" />;
    case 'text':
      return <Path d="M37 38.5h26M50 38.5v24" stroke={fg} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />;
    case 'sheets':
      return (
        <>
          <Rect x={37} y={37} width={11.5} height={11.5} rx={2.6} fill={fg} />
          <Rect x={51.5} y={37} width={11.5} height={11.5} rx={2.6} fill={fg} />
          <Rect x={37} y={51.5} width={11.5} height={11.5} rx={2.6} fill={fg} />
          <Rect x={51.5} y={51.5} width={11.5} height={11.5} rx={2.6} fill={fg} opacity={0.55} />
        </>
      );
    case 'pdf':
      return (
        <>
          <Path d="M40 36.5h13.5l7.5 7.5v18a2.5 2.5 0 0 1-2.5 2.5h-18.5a2.5 2.5 0 0 1-2.5-2.5v-23a2.5 2.5 0 0 1 2.5-2.5z" fill={fg} />
          <Path d="M53.5 36.5l7.5 7.5h-5a2.5 2.5 0 0 1-2.5-2.5z" fill="#000" opacity={0.22} />
          <Path d="M42.5 51.5h13M42.5 57.5h9" stroke={fg === '#FFFFFF' ? '#D8363A' : '#FFFFFF'} strokeWidth={3.2} strokeLinecap="round" />
        </>
      );
    case 'slides':
      return (
        <>
          <Rect x={35.5} y={37} width={29} height={19.5} rx={3} fill={fg} />
          <Path d="M47 42.2v9.2l7.6-4.6z" fill={fg === '#FFFFFF' ? '#E36C10' : '#FFFFFF'} />
          <Path d="M50 56.5v6M43.5 63.5h13" stroke={fg} strokeWidth={4.4} strokeLinecap="round" />
        </>
      );
    case 'cal': {
      const k2 = fg === '#FFFFFF' ? '#0C8E9A' : '#FFFFFF';
      return (
        <>
          <Rect x={36} y={38} width={28} height={25} rx={4} fill={fg} />
          <Path d="M43 35.5v5M57 35.5v5" stroke={fg} strokeWidth={4} strokeLinecap="round" />
          <Path d="M36 45.5h28" stroke={k2} strokeWidth={2.6} />
          <Rect x={41} y={50} width={5} height={4.5} rx={1.2} fill={k2} />
          <Rect x={48} y={50} width={5} height={4.5} rx={1.2} fill={k2} />
          <Rect x={55} y={50} width={5} height={4.5} rx={1.2} fill={k2} opacity={0.5} />
          <Rect x={41} y={56.5} width={5} height={4.5} rx={1.2} fill={k2} opacity={0.5} />
        </>
      );
    }
    case 'notes': {
      const k2 = fg === '#FFFFFF' ? '#6E45D8' : '#FFFFFF';
      return (
        <>
          <Rect x={37} y={35.5} width={26} height={29} rx={4} fill={fg} />
          <Path d="M42.5 44h15M42.5 50h15M42.5 56h8.5" stroke={k2} strokeWidth={3.2} strokeLinecap="round" />
        </>
      );
    }
    case 'suite': {
      const c = dark ? ['#FFCC1A', '#5B93F5', '#34B872', '#F7913F', '#F45B5E', '#A685F7'] : ['#141414', '#2F6FE4', '#1D8A4C', '#EE7A1B', '#E5383B', '#7B4FE0'];
      return (
        <>
          {[37.5, 43.25, 49, 54.75, 60.5].map((y, i) => (
            <Path key={i} d={`M38 ${y}h${i === 4 ? 15 : 24}`} stroke={c[i]} strokeWidth={3.8} strokeLinecap="round" />
          ))}
        </>
      );
    }
  }
}

/** Ikona značky – štvorec so zaoblením ako ikona aplikácie. */
const INVERSE: Record<BrandKey, { bg: [string, string]; fg: string }> = {
  suite: { bg: ['#232323', '#0E0E0E'], fg: '#FFCC1A' },
  scan: { bg: ['#232323', '#0E0E0E'], fg: '#FFCC1A' },
  text: { bg: ['#FFFFFF', '#EEF3FF'], fg: '#2459D1' },
  sheets: { bg: ['#FFFFFF', '#E7F5EC'], fg: '#157240' },
  slides: { bg: ['#FFFFFF', '#FFF1E5'], fg: '#D9600B' },
  pdf: { bg: ['#FFFFFF', '#FDECEC'], fg: '#C9252B' },
  notes: { bg: ['#FFFFFF', '#F1ECFE'], fg: '#5B34C4' },
  cal: { bg: ['#FFFFFF', '#E2F6F7'], fg: '#0A7F8C' },
};

export function BrandIcon({ k, size = 40, radius = 0.27, dark, inverse }: { k: BrandKey; size?: number; radius?: number; dark?: boolean; inverse?: boolean }) {
  const b = dark ? { bg: ['#232323', '#0E0E0E'] as [string, string], fg: '#FFCC1A' } : inverse ? INVERSE[k] : BRAND[k];
  if (inverse && (k === 'scan' || k === 'suite')) dark = true;
  const id = `g-${k}${dark ? 'd' : ''}${inverse ? 'i' : ''}`;
  return (
    <View style={{ width: size, height: size, borderRadius: size * radius, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={b.bg[0]} />
            <Stop offset="1" stopColor={b.bg[1]} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
        <Path d={FRAME} stroke={b.fg} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Glyph k={k} fg={b.fg} dark={dark} />
      </Svg>
    </View>
  );
}
