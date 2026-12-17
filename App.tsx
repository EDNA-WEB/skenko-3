import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Folder, Home as HomeIc, Plus, Settings as SetIc, Wrench } from 'lucide-react-native';
import { C, F } from './src/theme';
import { Busy, T } from './src/components/ui';
import { loadStore } from './src/store';
import { Tab, nav, scanNew, useNav } from './src/nav';
import Splash from './src/screens/Splash';
import Home from './src/screens/Home';
import Docs from './src/screens/Docs';
import Editor from './src/screens/Editor';
import Viewer from './src/screens/Viewer';
import Tools from './src/screens/Tools';
import Settings from './src/screens/Settings';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const [fonts] = useFonts({
    'Inter-Regular': require('./assets/fonts/Inter-Regular.otf'),
    'Inter-Medium': require('./assets/fonts/Inter-Medium.otf'),
    'Inter-SemiBold': require('./assets/fonts/Inter-SemiBold.otf'),
    'Inter-Bold': require('./assets/fonts/Inter-Bold.otf'),
    'Inter-ExtraBold': require('./assets/fonts/Inter-ExtraBold.otf'),
    'Inter-Black': require('./assets/fonts/Inter-Black.otf'),
  });
  const [ready, setReady] = useState(false);
  const [splash, setSplash] = useState(true);
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const navState = useNav();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    loadStore().finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!fonts) return;
    SplashScreen.hideAsync().catch(() => {});
    Animated.timing(progress, { toValue: ready ? 1 : 0.7, duration: ready ? 700 : 1200, useNativeDriver: false }).start(({ finished }) => {
      if (finished && ready)
        Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => setSplash(false));
    });
  }, [fonts, ready]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => nav.back());
    return () => sub.remove();
  }, []);

  if (!fonts) return null;

  const top = navState.stack[navState.stack.length - 1];
  let screen: React.ReactNode;
  if (top.name === 'editor') screen = <Editor key={top.id} id={top.id} />;
  else if (top.name === 'viewer') screen = <Viewer key={top.id + (top.page ?? 0)} id={top.id} page={top.page} q={top.q} />;
  else if (navState.tab === 'docs') screen = <Docs />;
  else if (navState.tab === 'tools') screen = <Tools />;
  else if (navState.tab === 'settings') screen = <Settings />;
  else screen = <Home />;

  const showTabs = top.name === 'tabs';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="dark" />
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: showTabs ? 0 : insets.bottom }}>{screen}</View>
      {showTabs && <TabBar tab={navState.tab} bottom={insets.bottom} />}
      <Busy text={navState.busy} />
      {splash && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Splash progress={progress} />
        </Animated.View>
      )}
    </View>
  );
}

function TabBar({ tab, bottom }: { tab: Tab; bottom: number }) {
  const items: ({ key: Tab; label: string; Icon: typeof HomeIc } | null)[] = [
    { key: 'home', label: 'Domov', Icon: HomeIc },
    { key: 'docs', label: 'Dokumenty', Icon: Folder },
    null,
    { key: 'tools', label: 'Nástroje', Icon: Wrench },
    { key: 'settings', label: 'Nastavenia', Icon: SetIc },
  ];
  return (
    <View style={[st.nav, { paddingBottom: bottom + 8 }]}>
      {items.map((it, i) =>
        it === null ? (
          <Pressable key="plus" style={st.item} onPress={scanNew}>
            <View style={st.plus}>
              <Plus size={26} color={C.ink} strokeWidth={2.4} />
            </View>
            <T style={[st.label, { color: C.ink, marginTop: 4 }]}>Skenovať</T>
          </Pressable>
        ) : (
          <Pressable key={it.key} style={st.item} onPress={() => nav.tab(it.key)}>
            <it.Icon size={22} color={tab === it.key ? C.yd : C.mute} strokeWidth={1.8} />
            <T style={[st.label, tab === it.key && { color: C.yd }]}>{it.label}</T>
          </Pressable>
        ),
      )}
    </View>
  );
}

const st = StyleSheet.create({
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: C.line,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 10,
  },
  item: { alignItems: 'center', gap: 4, width: 72 },
  label: { fontFamily: F.sb, fontSize: 11, color: C.mute },
  plus: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.y,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -30,
    borderWidth: 4,
    borderColor: '#fff',
    elevation: 8,
    shadowColor: C.y,
  },
});
