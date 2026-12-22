import React from 'react';
import { Pressable, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { C, F } from '../theme';
import { T } from './ui';
import { logError, shareCrashReport } from '../crashlog';

/** Keď sa obrazovka pokazí, appka nespadne – ukáže správu a dá sa pokračovať. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode; onReset?: () => void; resetKey?: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  componentDidCatch(err: Error, info: { componentStack?: string | null }) {
    logError({ message: err.message, stack: `${err.stack ?? ''}\n${info.componentStack ?? ''}` }, { fatal: false, where: 'obrazovka' });
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.err && prev.resetKey !== this.props.resetKey) this.setState({ err: null });
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, backgroundColor: C.bg }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' }}>
          <AlertTriangle size={34} color="#E5383B" strokeWidth={2} />
        </View>
        <T style={{ fontFamily: F.xb, fontSize: 20, marginTop: 18, textAlign: 'center' }}>Niečo sa pokazilo</T>
        <T style={{ color: C.mute, marginTop: 8, textAlign: 'center', lineHeight: 20 }}>Tvoje súbory sú v poriadku. Chybu som si zapísal – ak ju pošleš autorovi, rýchlejšie ju opraví.</T>
        <Pressable
          onPress={() => {
            this.setState({ err: null });
            this.props.onReset?.();
          }}
          style={{ marginTop: 24, height: 50, paddingHorizontal: 26, borderRadius: 25, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}
        >
          <T style={{ color: C.bg, fontFamily: F.b, fontSize: 15 }}>Späť na začiatok</T>
        </Pressable>
        <Pressable onPress={() => shareCrashReport().catch(() => {})} style={{ marginTop: 12, height: 46, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontFamily: F.b, fontSize: 14.5, color: C.ink2 }}>Poslať popis chyby</T>
        </Pressable>
      </View>
    );
  }
}
