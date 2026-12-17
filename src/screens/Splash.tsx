import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ScanLine } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from '../components/ui';

/** Žltá načítacia obrazovka podľa schváleného návrhu. */
export default function Splash({ progress }: { progress: Animated.Value }) {
  const beam = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(beam, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(beam, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [beam]);

  const ty = beam.interpolate({ inputRange: [0, 1], outputRange: [-30, 30] });
  const w = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={st.wrap}>
      <View style={st.center}>
        <View style={st.logo}>
          <View style={st.frame}>
            <ScanLine size={84} color={C.y} strokeWidth={2} />
            <View style={st.maskLine} />
          </View>
          <Animated.View style={[st.beam, { transform: [{ translateY: ty }] }]} />
        </View>
        <T style={st.name}>
          SKENKO <T style={[st.name, { color: '#fff' }]}>3</T>
        </T>
        <T style={st.tag}>Skener · PDF · Rozpoznanie textu</T>
      </View>
      <View style={st.bottom}>
        <View style={st.bar}>
          <Animated.View style={[st.barIn, { width: w }]} />
        </View>
        <T style={st.small}>Načítavam dokumenty…</T>
        <T style={st.credit}>Developed by Matúš Bereš</T>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.y, zIndex: 50 },
  center: { position: 'absolute', left: 0, right: 0, top: '27%', alignItems: 'center' },
  logo: {
    width: 132,
    height: 132,
    borderRadius: 34,
    backgroundColor: C.ink,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 14,
  },
  frame: { alignItems: 'center', justifyContent: 'center' },
  // skryje statickú čiaru ikony, namiesto nej beží animovaný lúč
  maskLine: { position: 'absolute', left: 20, right: 20, top: 39, height: 6, backgroundColor: C.ink },
  beam: {
    position: 'absolute',
    left: 26,
    right: 26,
    top: 64,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.y,
    shadowColor: C.y,
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },
  name: { fontFamily: F.bl, fontSize: 40, letterSpacing: -1, marginTop: 30, color: C.ink },
  tag: { fontFamily: F.sb, fontSize: 15, color: 'rgba(0,0,0,.6)', marginTop: 8 },
  bottom: { position: 'absolute', bottom: 56, left: 0, right: 0, alignItems: 'center', gap: 10 },
  bar: { width: 180, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,.15)', overflow: 'hidden' },
  barIn: { height: '100%', backgroundColor: C.ink, borderRadius: 3 },
  small: { fontFamily: F.m, fontSize: 13, color: 'rgba(0,0,0,.6)' },
  credit: { marginTop: 26, fontFamily: F.sb, fontSize: 12, color: 'rgba(0,0,0,.45)', letterSpacing: 0.3 },
});
