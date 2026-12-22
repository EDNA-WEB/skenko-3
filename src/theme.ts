import { Appearance } from 'react-native';
import { File, Paths } from 'expo-file-system';

/** Nastavenia vzhľadu a jazyka – čítajú sa hneď pri štarte (synchrónne), aby sa farby a texty nastavili pred vykreslením. */
export type UiPrefs = { theme: 'system' | 'light' | 'dark'; lang: 'system' | 'sk' | 'en' | 'cs' | 'pl'; onboarded: boolean };
const uiFile = new File(Paths.document, 'skenko-ui.json');
export const UI: UiPrefs = { theme: 'system', lang: 'system', onboarded: false };
try {
  if (uiFile.exists) Object.assign(UI, JSON.parse(uiFile.textSync()));
} catch {}
export function setUi(p: Partial<UiPrefs>) {
  Object.assign(UI, p);
  try {
    if (!uiFile.exists) uiFile.create();
    uiFile.write(JSON.stringify(UI));
  } catch {}
}

const LIGHT = {
  y: '#FFCC1A',
  yl: '#FFF6D1',
  yd: '#C99A00',
  ink: '#111111',
  ink2: '#4B5058',
  mute: '#8A8F98',
  line: '#E6E7EA',
  bg: '#FFFFFF',
  card: '#FFFFFF',
  soft: '#F6F7F9',
  inv: '#111111',
  red: '#D84343',
  green: '#1D9A5B',
  greenBg: '#E5F6EC',
  bar: 'rgba(255,255,255,0.96)',
  barLine: 'rgba(0,0,0,0.06)',
};
const DARK: typeof LIGHT = {
  y: '#FFCC1A',
  yl: '#3A3215',
  yd: '#FFD43B',
  ink: '#F3F4F6',
  ink2: '#C9CCD1',
  mute: '#8E9399',
  line: '#303236',
  bg: '#1B1C1E',
  card: '#242528',
  soft: '#2A2C2F',
  inv: '#3A3D42',
  red: '#F06464',
  green: '#34B872',
  greenBg: '#1D3326',
  bar: 'rgba(36,37,40,0.97)',
  barLine: 'rgba(255,255,255,0.06)',
};

export const isDark = UI.theme === 'dark' || (UI.theme === 'system' && Appearance.getColorScheme() === 'dark');
export const C = { ...(isDark ? DARK : LIGHT) };

export const F = {
  r: 'Inter-Regular',
  m: 'Inter-Medium',
  sb: 'Inter-SemiBold',
  b: 'Inter-Bold',
  xb: 'Inter-ExtraBold',
  bl: 'Inter-Black',
};
