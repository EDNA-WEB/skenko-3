// Záznam chýb a pádov priamo v telefóne – nikam sa neodosiela, kým ho používateľ sám nepošle.
import { File, Paths } from 'expo-file-system';
import { Platform, Share } from 'react-native';
import Constants from 'expo-constants';

export type CrashEntry = { t: number; fatal: boolean; msg: string; stack?: string; where?: string };
const file = new File(Paths.document, 'skenko-crash.json');
const MAX = 30;
let entries: CrashEntry[] = [];
let pendingFatal = false;
try {
  if (file.exists) {
    const d = JSON.parse(file.textSync());
    entries = d.entries ?? [];
    pendingFatal = !!d.pendingFatal;
  }
} catch {}

function save() {
  try {
    if (!file.exists) file.create();
    file.write(JSON.stringify({ entries, pendingFatal }));
  } catch {}
}

export function logError(e: unknown, opts: { fatal?: boolean; where?: string } = {}) {
  const err = e as any;
  const msg = String(err?.message ?? err ?? 'Neznáma chyba').slice(0, 500);
  const stack = typeof err?.stack === 'string' ? err.stack.split('\n').slice(0, 14).join('\n').slice(0, 2500) : undefined;
  const last = entries[entries.length - 1];
  if (last && last.msg === msg && Date.now() - last.t < 2000) return;
  entries = [...entries, { t: Date.now(), fatal: !!opts.fatal, msg, stack, where: opts.where }].slice(-MAX);
  if (opts.fatal) pendingFatal = true;
  save();
}

let installed = false;
export function installCrashLog() {
  if (installed) return;
  installed = true;
  const EU = (global as any).ErrorUtils;
  const prev = EU?.getGlobalHandler?.();
  EU?.setGlobalHandler?.((e: unknown, isFatal?: boolean) => {
    logError(e, { fatal: !!isFatal, where: 'global' });
    prev?.(e, isFatal);
  });
  const tracker = (global as any).HermesInternal?.enablePromiseRejectionTracker;
  tracker?.({ allRejections: true, onUnhandled: (_id: number, err: unknown) => logError(err, { where: 'promise' }) });
}

export const getCrashes = () => entries;
/** Ak appka minule spadla, vráti true (raz). */
export function takePendingFatal() {
  const p = pendingFatal;
  if (p) {
    pendingFatal = false;
    save();
  }
  return p;
}
export function clearCrashes() {
  entries = [];
  pendingFatal = false;
  save();
}

export function crashReport() {
  const v = Constants.expoConfig?.version ?? '?';
  const head = `SKENKO 3 ${v} · Android ${Platform.Version} · ${new Date().toISOString()}`;
  const body = entries
    .slice()
    .reverse()
    .map((e) => `[${new Date(e.t).toLocaleString('sk-SK')}] ${e.fatal ? 'PÁD' : 'chyba'}${e.where ? ` (${e.where})` : ''}\n${e.msg}${e.stack ? `\n${e.stack}` : ''}`)
    .join('\n\n');
  return `${head}\n\n${body || 'Žiadne zaznamenané chyby.'}`;
}

export function shareCrashReport() {
  return Share.share({ title: 'SKENKO – popis chyby', message: crashReport() });
}
