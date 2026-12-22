import { FileText, ScanLine, Sheet, FileType2, Presentation, NotebookPen, CalendarDays } from 'lucide-react-native';

export type ModuleKey = 'scan' | 'text' | 'sheets' | 'slides' | 'pdf' | 'notes' | 'cal';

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
  slides: {
    key: 'slides',
    name: 'Slides',
    color: '#EE7A1B',
    soft: '#FFF1E5',
    fg: '#FFFFFF',
    dark: '#C85E08',
    desc: 'Prezentácie, snímky a prezentovanie, kompatibilné s .pptx',
    Icon: Presentation,
  },
  pdf: {
    key: 'pdf',
    name: 'PDF',
    color: '#E5383B',
    soft: '#FDECEC',
    fg: '#FFFFFF',
    dark: '#C62828',
    desc: 'Čítanie, vytváranie a úpravy PDF súborov',
    Icon: FileType2,
  },
  notes: {
    key: 'notes',
    name: 'Notes',
    color: '#7B4FE0',
    soft: '#F1ECFE',
    fg: '#FFFFFF',
    dark: '#5B34C4',
    desc: 'Rýchle poznámky, zoznamy, diktafón a diktovanie',
    Icon: NotebookPen,
  },
  cal: {
    key: 'cal',
    name: 'Calendar',
    color: '#0E9AA7',
    soft: '#E2F6F7',
    fg: '#FFFFFF',
    dark: '#0A7F8C',
    desc: 'Kalendár, udalosti, pripomienky, sviatky a meniny',
    Icon: CalendarDays,
  },
};

export const MODULE_ORDER: ModuleKey[] = ['scan', 'text', 'sheets', 'slides', 'pdf', 'notes', 'cal'];
