import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, BackHandler, Pressable, StyleSheet, View , AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { listenIncoming } from './src/incoming';
import { preloadEditors } from './src/editorHtml';
import { prefetchOcr } from './modules/skenko-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Folder, Home as HomeIc, LayoutGrid, Plus, ScanLine, Settings as SetIc } from 'lucide-react-native';
import { C, F, UI, isDark, setUi } from './src/theme';
import { installI18n, tr } from './src/i18n';
import { Busy, T } from './src/components/ui';
import { CreateAction, CreateMenu, ModuleSwitcher, createIcons } from './src/components/modui';
import { loadStore } from './src/store';
import { loadOffice } from './src/files';
import { MODULES } from './src/modules';
import { Tab, nav, scanNew, useNav } from './src/nav';
import Splash from './src/screens/Splash';
import Home from './src/screens/Home';
import ToolsHub from './src/screens/ToolsHub';
import ScanHub from './src/screens/ScanHub';
import OcrResult from './src/screens/OcrResult';
import TestScan from './src/screens/TestScan';
import IdPhoto from './src/screens/IdPhoto';
import Onboarding from './src/screens/Onboarding';
import PasswordPrompt from './src/components/PasswordPrompt';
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
import { installCrashLog, shareCrashReport, takePendingFatal } from './src/crashlog';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import CalendarHome, { newEventAt } from './src/screens/CalendarHome';
import EventEditor from './src/screens/EventEditor';
import { loadCalendar, onReminderTap } from './src/calendar';
import NotesHome, { newNote } from './src/screens/NotesHome';
import NoteEditor from './src/screens/NoteEditor';
import { flushNotes, loadNotes } from './src/notes';
import SlidesHome, { importSlides, newSlidesFile } from './src/screens/SlidesHome';
import { usePresenting } from './src/presenting';
import { useTabsHidden } from './src/tabsHidden';

SplashScreen.preventAutoHideAsync().catch(() => {});
installI18n();
installCrashLog();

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
        <View style={{ backgroundColor: C.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line }}>
          <T style={{ fontSize: 12, color: C.ink2 }} selectable>
            {detail}
          </T>
        </View>
        <Pressable onPress={() => Clipboard.setStringAsync(detail)} style={{ height: 48, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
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
  const insets0 = useSafeAreaInsets();
  const presenting = usePresenting();
  const tabsHidden = useTabsHidden();
  // pri prezentovaní ide editor cez celú obrazovku
  const insets = presenting ? { top: 0, bottom: 0, left: 0, right: 0 } : insets0;
  const [showOnb, setShowOnb] = useState(!UI.onboarded);

  useEffect(() => {
    const off = onReminderTap((id) => {
      nav.module('cal');
      nav.push({ name: 'calEvent', id });
    });
    return off;
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st !== 'active' && flushNotes());
    return () => sub.remove();
  }, []);
  useEffect(() => {
    Promise.all([loadStore(), loadOffice(), loadNotes(), loadCalendar()]).finally(() => {
      setReady(true);
      if (takePendingFatal())
        setTimeout(
          () =>
            Alert.alert(tr('SCANKO sa minule neočakávane zavrelo'), tr('Popis chyby je uložený v telefóne. Ak ho pošleš autorovi, chybu rýchlejšie opraví.'), [
              { text: tr('Nie') },
              { text: tr('Poslať'), onPress: () => shareCrashReport().catch(() => {}) },
            ]),
          1500,
        );
    });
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
  else if (top.name === 'textEditor') screen = <TextEditor key={top.id} id={top.id} then={top.then} />;
  else if (top.name === 'scanner') screen = <Scanner />;
  else if (top.name === 'ocrResult') screen = <OcrResult />;
  else if (top.name === 'testScan') screen = <TestScan />;
  else if (top.name === 'idPhoto') screen = <IdPhoto />;
  else if (top.name === 'pdfEditor') screen = <PdfEditor key={top.id} id={top.id} tool={top.tool} />;
  else if (top.name === 'sheetEditor') screen = <TextEditor key={top.id} id={top.id} kind="sheets" then={top.then} />;
  else if (top.name === 'calEvent') screen = <EventEditor key={`${top.id ?? 'new'}${top.start ?? ''}`} id={top.id} start={top.start} allDay={top.allDay} voice={top.voice} noteId={top.noteId} />;
  else if (top.name === 'noteEditor') screen = <NoteEditor key={top.id} id={top.id} start={top.start} />;
  else if (top.name === 'slidesEditor') screen = <TextEditor key={top.id} id={top.id} kind="slides" />;
  else if (navState.tab === 'files') screen = <Files />;
  else if (navState.tab === 'search') screen = <Files search />;
  else if (navState.tab === 'scan') screen = <ScanHub />;
  else if (navState.tab === 'tools') screen = <ToolsHub />;
  else if (navState.tab === 'settings') screen = <Settings />;
  else if (mod === 'scan') screen = <ScanHome />;
  else if (mod === 'text') screen = <TextHome />;
  else if (mod === 'sheets') screen = <SheetsHome />;
  else if (mod === 'slides') screen = <SlidesHome />;
  else if (mod === 'pdf') screen = <PdfHome />;
  else if (mod === 'notes') screen = <NotesHome />;
  else if (mod === 'cal') screen = <CalendarHome />;
  else screen = <Home />;

  const showTabs = top.name === 'tabs';
  const fullBleed = top.name === 'calEvent' || top.name === 'noteEditor' || top.name === 'textEditor' || top.name === 'sheetEditor' || top.name === 'slidesEditor' || top.name === 'pdfEditor' || top.name === 'scanner';
  const topColor = top.name === 'textEditor' ? '#3F7BEE' : top.name === 'sheetEditor' ? '#239A5A' : top.name === 'slidesEditor' ? (presenting ? '#000000' : '#F2862A') : top.name === 'scanner' ? '#101214' : null;

  const actions: CreateAction[] = (() => {
    const scan: CreateAction = { key: 'scan', m: 'scan', label: 'Skenovať dokument', sub: 'kamera nájde okraje papiera sama', icon: createIcons.scan(), onPress: () => { nav.module('scan'); scanNew(); } };
    const text: CreateAction = { key: 'text', m: 'text', label: 'Nový textový dokument', sub: 'píš a formátuj ako vo Worde', icon: createIcons.text(), onPress: () => { nav.module('text'); newTextDoc(); } };
    const docx: CreateAction = { key: 'docx', m: 'text', label: 'Otvoriť Word dokument', sub: '.docx alebo .txt z telefónu', icon: createIcons.import(), onPress: () => { nav.module('text'); importDocx(); } };
    const pdf: CreateAction = { key: 'pdf', m: 'pdf', label: 'Otvoriť PDF', sub: 'čítať, podpísať, upraviť, vyplniť', icon: createIcons.import(), onPress: () => { nav.module('pdf'); openPdfFlow(); } };
    const sign: CreateAction = { key: 'sign', m: 'pdf', label: 'Podpísať PDF', sub: 'podpis prstom priamo do PDF', icon: createIcons.sign(), onPress: () => { nav.module('pdf'); openPdfFlow('sign'); } };
    const sheet: CreateAction = { key: 'sheet', m: 'sheets', label: 'Nová tabuľka', sub: 'vzorce, grafy, formátovanie ako v Exceli', icon: createIcons.sheet(), onPress: () => { nav.module('sheets'); newSheetFile(); } };
    const xlsx: CreateAction = { key: 'xlsx', m: 'sheets', label: 'Otvoriť tabuľku Excel', sub: '.xlsx alebo .csv z telefónu', icon: createIcons.import(), onPress: () => { nav.module('sheets'); importSheet(); } };
    const slides: CreateAction = { key: 'slides', m: 'slides', label: 'Nová prezentácia', sub: 'snímky, motívy a prezentovanie ako v PowerPointe', icon: createIcons.slides(), onPress: () => { nav.module('slides'); newSlidesFile(); } };
    const pptx: CreateAction = { key: 'pptx', m: 'slides', label: 'Otvoriť PowerPoint', sub: '.pptx z telefónu', icon: createIcons.import(), onPress: () => { nav.module('slides'); importSlides(); } };
    const ev: CreateAction = { key: 'ev', m: 'cal', label: 'Nová udalosť', sub: 'termín s pripomienkou v kalendári', icon: createIcons.cal(), onPress: () => newEventAt() };
    const note: CreateAction = { key: 'note', m: 'notes', label: 'Nová poznámka', sub: 'text, zoznam úloh, fotky a nahrávky', icon: createIcons.notes(), onPress: () => newNote() };
    if (mod === 'slides') return [slides, pptx, scan];
    if (mod === 'text') return [text, docx, scan];
    if (mod === 'sheets') return [sheet, xlsx, text, scan];
    if (mod === 'scan') return [scan, text];
    if (mod === 'pdf') return [pdf, sign, scan];
    return [scan, text, sheet, slides, pdf, note, ev, docx, xlsx, pptx];
  })();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={topColor || isDark || showOnb ? 'light' : 'dark'} hidden={presenting} />
      {topColor && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: topColor, zIndex: 2 }} />}
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: showTabs || fullBleed ? (fullBleed ? insets.bottom : 0) : insets.bottom, backgroundColor: C.bg }}>
        <ErrorBoundary resetKey={`${top.name}:${(top as any).id ?? ''}:${navState.tab}:${mod ?? ''}`} onReset={() => nav.module(null)}>
          {screen}
        </ErrorBoundary>
      </View>
      {showTabs && navState.tab === 'home' && mod !== 'notes' && mod !== 'cal' && (
        <Pressable onPress={() => nav.create(true)} style={({ pressed }) => [st.fab, { bottom: insets.bottom + 100 }, pressed && { transform: [{ scale: 0.94 }] }]}>
          <Plus size={30} color="#111" strokeWidth={2.4} />
        </Pressable>
      )}
      {showTabs && !tabsHidden && <BottomBar tab={navState.tab} bottom={insets.bottom} />}
      <CreateMenu visible={navState.createOpen} actions={actions} />
      <ModuleSwitcher visible={navState.switcherOpen} current={mod} />
      <Busy text={navState.busy} />
      <PasswordPrompt />
      {showOnb && !splash && (
        <Onboarding
          onDone={() => {
            setUi({ onboarded: true });
            setShowOnb(false);
          }}
        />
      )}
      {splash && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Splash progress={progress} />
        </Animated.View>
      )}
    </View>
  );
}

function BottomBar({ tab, bottom }: { tab: Tab; bottom: number }) {
  const items: { key: Tab | 'scan'; label: string; Icon: typeof HomeIc }[] = [
    { key: 'home', label: 'Domov', Icon: HomeIc },
    { key: 'files', label: 'Súbory', Icon: Folder },
    { key: 'scan', label: 'Skenovať', Icon: ScanLine },
    { key: 'tools', label: 'Nástroje', Icon: LayoutGrid },
    { key: 'settings', label: 'Nastavenia', Icon: SetIc },
  ];
  const activeKey = tab === 'search' ? 'files' : tab;
  return (
    <View style={[st.wrap, { bottom: bottom + 12 }]} pointerEvents="box-none">
      <View style={[st.bar, { backgroundColor: C.bar, borderColor: C.line }]}>
        {items.map((it) => {
          const on = it.key === activeKey;
          const scan = it.key === 'scan';
          return (
            <Pressable
              key={it.key}
              style={({ pressed }) => [st.item, on && { backgroundColor: isDark ? 'rgba(255,204,26,.16)' : '#FFF3C4' }, pressed && { opacity: 0.7 }]}
              onPress={() => {
                if (it.key === 'home') return nav.module(null);
                nav.tab(it.key as Tab);
              }}
            >
              {scan ? (
                <View style={st.scanBtn}>
                  <ScanLine size={22} color="#111" strokeWidth={2.2} />
                </View>
              ) : (
                <it.Icon size={22} color={on ? (isDark ? C.y : '#111') : C.mute} strokeWidth={on ? 2.3 : 1.9} />
              )}
              <T style={{ fontFamily: on ? F.b : F.sb, fontSize: 10.5, color: on ? C.ink : C.mute }} numberOfLines={1}>
                {it.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12 },
  bar: { height: 76, borderRadius: 30, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6, elevation: 12, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  item: { alignItems: 'center', gap: 4, width: 70, paddingVertical: 7, borderRadius: 22 },
  scanBtn: { width: 40, height: 30, borderRadius: 11, backgroundColor: '#FFCC1A', alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 20, width: 60, height: 60, borderRadius: 22, backgroundColor: '#FFCC1A', alignItems: 'center', justifyContent: 'center', elevation: 10, shadowColor: '#B88A00', shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
});
