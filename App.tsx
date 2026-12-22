import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { listenIncoming } from './src/incoming';
import { preloadEditors } from './src/editorHtml';
import { prefetchOcr } from './modules/skenko-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { BlurTargetView, BlurView } from 'expo-blur';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Folder, Home as HomeIc, Plus, Search, Settings as SetIc } from 'lucide-react-native';
import { C, F } from './src/theme';
import { Busy, T } from './src/components/ui';
import { CreateAction, CreateMenu, ModuleSwitcher, createIcons } from './src/components/modui';
import { loadStore } from './src/store';
import { loadOffice } from './src/files';
import { MODULES } from './src/modules';
import { Tab, nav, scanNew, useNav } from './src/nav';
import Splash from './src/screens/Splash';
import Hub from './src/screens/Hub';
import ScanHome from './src/screens/ScanHome';
import Docs from './src/screens/Docs';
import Editor from './src/screens/Editor';
import Viewer from './src/screens/Viewer';
import Tools from './src/screens/Tools';
import Settings from './src/screens/Settings';
import Files from './src/screens/Files';
import TextHome, { importDocx, newTextDoc } from './src/screens/TextHome';
import TextEditor from './src/screens/TextEditor';
import PdfHome, { openPdfFlow } from './src/screens/PdfHome';
import PdfEditor from './src/screens/PdfEditor';
import Scanner from './src/screens/Scanner';
import SheetsHome, { importSheet, newSheetFile } from './src/screens/SheetsHome';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  return (
    <SafeAreaProvider>
      <Guard>
        <Root />
      </Guard>
    </SafeAreaProvider>
  );
}

/** Keď niečo spadne, appka nezostane biela – ukáže chybu a dá sa pokračovať. */
class Guard extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    const e = this.state.err;
    if (!e) return this.props.children;
    const detail = `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 6).join('\n')}`;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, paddingTop: 80, gap: 14 }}>
        <T style={{ fontFamily: F.xb, fontSize: 22 }}>Ups, niečo sa pokazilo</T>
        <T style={{ color: C.ink2, lineHeight: 21 }}>Tvoje dokumenty sú v bezpečí. Skopíruj chybu a pošli ju vývojárovi, potom pokračuj.</T>
        <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line }}>
          <T style={{ fontSize: 12, color: C.ink2 }} selectable>
            {detail}
          </T>
        </View>
        <Pressable onPress={() => Clipboard.setStringAsync(detail)} style={{ height: 48, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
          <T style={{ fontFamily: F.b }}>Kopírovať chybu</T>
        </Pressable>
        <Pressable
          onPress={() => {
            nav.module(null);
            this.setState({ err: null });
          }}
          style={{ height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink }}
        >
          <T style={{ fontFamily: F.b, color: '#fff' }}>Pokračovať</T>
        </Pressable>
      </View>
    );
  }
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
  const blurTarget = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    Promise.all([loadStore(), loadOffice()]).finally(() => setReady(true));
  }, []);

  // súbory otvorené z iných appiek (e-mail, WhatsApp, Súbory)
  useEffect(() => {
    if (!ready) return;
    preloadEditors();
    prefetchOcr().catch(() => {});
    return listenIncoming();
  }, [ready]);

  useEffect(() => {
    if (!fonts) return;
    SplashScreen.hideAsync().catch(() => {});
    Animated.timing(progress, { toValue: ready ? 1 : 0.7, duration: ready ? 700 : 1200, useNativeDriver: false }).start(({ finished }) => {
      if (finished && ready) Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => setSplash(false));
    });
  }, [fonts, ready]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => nav.back());
    return () => sub.remove();
  }, []);

  if (!fonts) return null;

  const top = navState.stack[navState.stack.length - 1];
  const mod = navState.module;
  let screen: React.ReactNode;
  if (top.name === 'editor') screen = <Editor key={top.id} id={top.id} />;
  else if (top.name === 'viewer') screen = <Viewer key={top.id + (top.page ?? 0)} id={top.id} page={top.page} q={top.q} />;
  else if (top.name === 'scanDocs') screen = <Docs />;
  else if (top.name === 'scanTools') screen = <Tools />;
  else if (top.name === 'textEditor') screen = <TextEditor key={top.id} id={top.id} />;
  else if (top.name === 'scanner') screen = <Scanner />;
  else if (top.name === 'pdfEditor') screen = <PdfEditor key={top.id} id={top.id} tool={top.tool} />;
  else if (top.name === 'sheetEditor') screen = <TextEditor key={top.id} id={top.id} kind="sheets" />;
  else if (navState.tab === 'files') screen = <Files />;
  else if (navState.tab === 'search') screen = <Files search />;
  else if (navState.tab === 'settings') screen = <Settings />;
  else if (mod === 'scan') screen = <ScanHome />;
  else if (mod === 'text') screen = <TextHome />;
  else if (mod === 'sheets') screen = <SheetsHome />;
  else if (mod === 'pdf') screen = <PdfHome />;
  else screen = <Hub />;

  const showTabs = top.name === 'tabs';
  const fullBleed = top.name === 'textEditor' || top.name === 'sheetEditor' || top.name === 'pdfEditor' || top.name === 'scanner';
  const topColor = top.name === 'textEditor' ? '#3F7BEE' : top.name === 'sheetEditor' ? '#239A5A' : top.name === 'scanner' ? '#101214' : null;

  const actions: CreateAction[] = (() => {
    const scan: CreateAction = { key: 'scan', m: 'scan', label: 'Skenovať dokument', sub: 'kamera nájde okraje papiera sama', icon: createIcons.scan(), onPress: () => { nav.module('scan'); scanNew(); } };
    const text: CreateAction = { key: 'text', m: 'text', label: 'Nový textový dokument', sub: 'píš a formátuj ako vo Worde', icon: createIcons.text(), onPress: () => { nav.module('text'); newTextDoc(); } };
    const docx: CreateAction = { key: 'docx', m: 'text', label: 'Otvoriť Word dokument', sub: '.docx alebo .txt z telefónu', icon: createIcons.import(), onPress: () => { nav.module('text'); importDocx(); } };
    const pdf: CreateAction = { key: 'pdf', m: 'pdf', label: 'Otvoriť PDF', sub: 'čítať, podpísať, upraviť, vyplniť', icon: createIcons.import(), onPress: () => { nav.module('pdf'); openPdfFlow(); } };
    const sign: CreateAction = { key: 'sign', m: 'pdf', label: 'Podpísať PDF', sub: 'podpis prstom priamo do PDF', icon: createIcons.sign(), onPress: () => { nav.module('pdf'); openPdfFlow('sign'); } };
    const sheet: CreateAction = { key: 'sheet', m: 'sheets', label: 'Nová tabuľka', sub: 'vzorce, grafy, formátovanie ako v Exceli', icon: createIcons.sheet(), onPress: () => { nav.module('sheets'); newSheetFile(); } };
    const xlsx: CreateAction = { key: 'xlsx', m: 'sheets', label: 'Otvoriť tabuľku Excel', sub: '.xlsx alebo .csv z telefónu', icon: createIcons.import(), onPress: () => { nav.module('sheets'); importSheet(); } };
    if (mod === 'text') return [text, docx, scan];
    if (mod === 'sheets') return [sheet, xlsx, text, scan];
    if (mod === 'scan') return [scan, text];
    if (mod === 'pdf') return [pdf, sign, scan];
    return [scan, text, sheet, pdf, docx, xlsx];
  })();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={topColor ? 'light' : 'dark'} />
      {topColor && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: topColor, zIndex: 2 }} />}
      <BlurTargetView ref={blurTarget} style={{ flex: 1, paddingTop: insets.top, paddingBottom: showTabs || fullBleed ? (fullBleed ? insets.bottom : 0) : insets.bottom, backgroundColor: C.bg }}>
        {screen}
      </BlurTargetView>
      {showTabs && <GlassBar tab={navState.tab} bottom={insets.bottom} blurTarget={blurTarget} />}
      <CreateMenu visible={navState.createOpen} actions={actions} />
      <ModuleSwitcher visible={navState.switcherOpen} current={mod} />
      <Busy text={navState.busy} />
      {splash && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Splash progress={progress} />
        </Animated.View>
      )}
    </View>
  );
}

function GlassBar({ tab, bottom, blurTarget }: { tab: Tab; bottom: number; blurTarget: React.RefObject<React.ComponentRef<typeof View> | null> }) {
  const mod = useNav().module;
  const M = mod ? MODULES[mod] : MODULES.scan;
  const items: ({ key: Tab; label: string; Icon: typeof HomeIc } | null)[] = [
    { key: 'home', label: 'Domov', Icon: HomeIc },
    { key: 'files', label: 'Súbory', Icon: Folder },
    null,
    { key: 'search', label: 'Hľadať', Icon: Search },
    { key: 'settings', label: 'Nastavenia', Icon: SetIc },
  ];
  return (
    <View style={[st.wrap, { bottom: bottom + 12 }]} pointerEvents="box-none">
      <View style={st.bar}>
        <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurViewSdk31Plus" intensity={60} tint="light" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.62)' }]} />
        {items.map((it) =>
          it === null ? (
            <Pressable key="plus" onPress={() => nav.create(true)} style={({ pressed }) => [st.plus, { backgroundColor: M.color, shadowColor: M.color }, pressed && { transform: [{ scale: 0.94 }] }]}>
              <Plus size={28} color={M.fg} strokeWidth={2.4} />
            </Pressable>
          ) : (
            <Pressable key={it.key} style={[st.item, tab === it.key && { backgroundColor: M.color + '38' }]} onPress={() => nav.tab(it.key)}>
              <it.Icon size={22} color={tab === it.key ? C.ink : '#6B7079'} strokeWidth={1.9} />
              <T style={[st.label, tab === it.key && { color: C.ink }]}>{it.label}</T>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14 },
  bar: {
    height: 72,
    borderRadius: 26,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
    elevation: 12,
    shadowColor: '#111',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  item: { alignItems: 'center', gap: 3, width: 66, paddingVertical: 7, borderRadius: 18 },
  label: { fontFamily: F.sb, fontSize: 10.5, color: '#6B7079' },
  plus: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
});
