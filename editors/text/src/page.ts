export type PageSettings = {
  size: string;
  orientation: 'portrait' | 'landscape';
  margins: { top: number; bottom: number; left: number; right: number }; // cm
  columns: number;
  color: string | null;
  border: boolean;
  watermark: string | null;
  header: string;
  footer: string;
  pageNumbers: boolean;
  defaultFont: string;
  defaultSize: number;
};

export const PAGE_SIZES: Record<string, { w: number; h: number; label: string }> = {
  A4: { w: 210, h: 297, label: 'A4' },
  A5: { w: 148, h: 210, label: 'A5' },
  A3: { w: 297, h: 420, label: 'A3' },
  Letter: { w: 215.9, h: 279.4, label: 'Letter' },
  Legal: { w: 215.9, h: 355.6, label: 'Legal' },
  DL: { w: 110, h: 220, label: 'Obálka' },
};

export const MARGINS: Record<string, { label: string; sub: string; m: PageSettings['margins'] }> = {
  normal: { label: 'Normálne', sub: '2,5 cm všade', m: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 } },
  narrow: { label: 'Úzke', sub: '1,27 cm', m: { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 } },
  moderate: { label: 'Stredné', sub: '2,54 / 1,91 cm', m: { top: 2.54, bottom: 2.54, left: 1.91, right: 1.91 } },
  wide: { label: 'Široké', sub: '5,08 cm zľava/sprava', m: { top: 2.54, bottom: 2.54, left: 5.08, right: 5.08 } },
};

export const defaultPage = (): PageSettings => ({
  size: 'A4',
  orientation: 'portrait',
  margins: { ...MARGINS.normal.m },
  columns: 1,
  color: null,
  border: false,
  watermark: null,
  header: '',
  footer: '',
  pageNumbers: false,
  defaultFont: 'Calibri',
  defaultSize: 11,
});
