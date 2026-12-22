import { useSyncExternalStore } from 'react';
import { Directory, File, Paths } from 'expo-file-system';

/** Priečinky z telefónu, ktoré používateľ povolil (Android: prístup cez výber priečinka). */
export type PhoneFile = { uri: string; name: string; size: number; modified: number; kind: 'pdf' | 'text' | 'sheets' | 'slides' };
const store = new File(Paths.document, 'skenko-folders.json');
let folders: string[] = [];
try {
  if (store.exists) folders = JSON.parse(store.textSync());
} catch {}
const subs = new Set<() => void>();
let snap = folders;
const save = () => {
  snap = [...folders];
  try {
    if (!store.exists) store.create();
    store.write(JSON.stringify(folders));
  } catch {}
  subs.forEach((f) => f());
};

export function useFolders() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => snap,
  );
}

export async function addFolder() {
  const d = await Directory.pickDirectoryAsync();
  if (!d?.uri) return;
  if (!folders.includes(d.uri)) folders.push(d.uri);
  save();
}
export function removeFolder(uri: string) {
  folders = folders.filter((f) => f !== uri);
  save();
}

const kindOf = (n: string): PhoneFile['kind'] | null =>
  /\.pdf$/i.test(n) ? 'pdf' : /\.(docx|txt)$/i.test(n) ? 'text' : /\.(xlsx|csv)$/i.test(n) ? 'sheets' : /\.pptx$/i.test(n) ? 'slides' : null;

export function folderName(uri: string) {
  try {
    const last = decodeURIComponent(uri).split(/[/:]/).filter(Boolean).pop();
    return last || uri;
  } catch {
    return uri;
  }
}

/** Zoznam PDF, Word a Excel súborov v povolených priečinkoch (aj o úroveň hlbšie). */
export function listPhoneFiles(): { files: PhoneFile[]; broken: string[] } {
  const files: PhoneFile[] = [];
  const broken: string[] = [];
  const walk = (dir: Directory, depth: number) => {
    for (const it of dir.list()) {
      if (it instanceof Directory) {
        if (depth < 1) walk(it, depth + 1);
        continue;
      }
      const k = kindOf(it.name);
      if (!k) continue;
      files.push({ uri: it.uri, name: it.name, size: it.size ?? 0, modified: it.modificationTime ?? 0, kind: k });
    }
  };
  for (const f of folders) {
    try {
      walk(new Directory(f), 0);
    } catch {
      broken.push(f);
    }
  }
  files.sort((a, b) => b.modified - a.modified);
  return { files, broken };
}
