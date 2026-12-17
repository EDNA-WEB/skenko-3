import { FileText, ScanLine, Sheet } from 'lucide-react-native';

export type ModuleKey = 'scan' | 'text' | 'sheets';

export const MODULES: Record<
  ModuleKey,
  { key: ModuleKey; name: string; color: string; soft: string; fg: string; dark: string; desc: string; Icon: typeof ScanLine }
> = {
  scan: {
    key: 'scan',
    name: 'Scan',
    color: '#FFCC1A',
    soft: '#FFF6D1',
    fg: '#111111',
    dark: '#C99A00',
    desc: 'Skenovanie do PDF, rozpoznanie textu, úpravy PDF',
    Icon: ScanLine,
  },
  text: {
    key: 'text',
    name: 'Text',
    color: '#2F6FE4',
    soft: '#EEF3FF',
    fg: '#FFFFFF',
    dark: '#2F6FE4',
    desc: 'Písanie a formátovanie dokumentov, kompatibilné s .docx',
    Icon: FileText,
  },
  sheets: {
    key: 'sheets',
    name: 'Sheets',
    color: '#1D8A4C',
    soft: '#E7F5EC',
    fg: '#FFFFFF',
    dark: '#1D8A4C',
    desc: 'Tabuľky, vzorce, grafy, kompatibilné s .xlsx',
    Icon: Sheet,
  },
};

export const MODULE_ORDER: ModuleKey[] = ['scan', 'text', 'sheets'];
