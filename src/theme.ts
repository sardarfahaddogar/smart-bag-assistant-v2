import { ColorSchemeName } from 'react-native';
import { SurfaceAppearance, ThemeMode } from './types';

export interface ThemePalette {
  mode: 'light' | 'dark';
  appearance: SurfaceAppearance;
  isDark: boolean;
  isGlass: boolean;
  statusBarStyle: 'light-content' | 'dark-content';
  background: string;
  backgroundSecondary: string;
  surface: string;
  surfaceElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  icon: string;
  inputBackground: string;
  placeholder: string;
  tabBackground: string;
  modalBackground: string;
  modalBackdrop: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  blurTint: 'light' | 'dark';
  blurIntensity: number;
  neonPrimary: string;
  neonSecondary: string;
  neonStrokeOpacity: number;
  neonGlowOpacity: number;
}

export const RADII = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 26,
  pill: 999,
} as const;

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
} as const;

export function getThemePalette(
  themeMode: ThemeMode,
  surfaceAppearance: SurfaceAppearance,
  systemScheme?: ColorSchemeName | null
): ThemePalette {
  const resolvedMode: 'light' | 'dark' =
    themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;

  const isDark = resolvedMode === 'dark';
  const isGlass = surfaceAppearance === 'glass';

  if (isDark) {
    return {
      mode: 'dark',
      appearance: surfaceAppearance,
      isDark: true,
      isGlass,
      statusBarStyle: 'light-content',
      background: '#03050A',
      backgroundSecondary: '#080C15',
      surface: isGlass ? 'rgba(16, 23, 38, 0.80)' : '#101726',
      surfaceElevated: isGlass ? 'rgba(24, 33, 52, 0.90)' : '#182236',
      textPrimary: '#F4F7FF',
      textSecondary: '#C2CEE3',
      textMuted: '#8897B3',
      border: isGlass ? 'rgba(148, 163, 184, 0.22)' : '#243047',
      borderStrong: isGlass ? 'rgba(148, 163, 184, 0.36)' : '#344463',
      accent: '#38BDF8',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      accentText: '#06101D',
      icon: '#E2E8F0',
      inputBackground: isGlass ? 'rgba(6, 9, 18, 0.88)' : '#090D17',
      placeholder: '#6F7F9E',
      tabBackground: isGlass ? 'rgba(10, 14, 24, 0.82)' : '#0C121F',
      modalBackground: isGlass ? 'rgba(12, 18, 31, 0.95)' : '#0F1626',
      modalBackdrop: 'rgba(0, 0, 0, 0.72)',
      danger: '#F87171',
      dangerSoft: 'rgba(248, 113, 113, 0.16)',
      success: '#34D399',
      successSoft: 'rgba(52, 211, 153, 0.16)',
      warning: '#FBBF24',
      warningSoft: 'rgba(251, 191, 36, 0.16)',
      blurTint: 'dark',
      blurIntensity: isGlass ? 46 : 0,
      neonPrimary: '#38BDF8',
      neonSecondary: '#8B5CF6',
      neonStrokeOpacity: isGlass ? 0.28 : 0.16,
      neonGlowOpacity: isGlass ? 0.14 : 0.07,
    };
  }

  return {
    mode: 'light',
    appearance: surfaceAppearance,
    isDark: false,
    isGlass,
    statusBarStyle: 'dark-content',
    background: '#F3F6FB',
    backgroundSecondary: '#E7EEF8',
    surface: isGlass ? 'rgba(255, 255, 255, 0.78)' : '#FFFFFF',
    surfaceElevated: isGlass ? 'rgba(255, 255, 255, 0.92)' : '#FFFFFF',
    textPrimary: '#0B1220',
    textSecondary: '#3E4B63',
    textMuted: '#55637D',
    border: isGlass ? 'rgba(15, 23, 42, 0.11)' : '#DCE4F0',
    borderStrong: isGlass ? 'rgba(15, 23, 42, 0.20)' : '#C4D0E3',
    accent: '#0052CC',
    accentSoft: 'rgba(0, 102, 255, 0.11)',
    accentText: '#FFFFFF',
    icon: '#1E293B',
    inputBackground: isGlass ? 'rgba(255, 255, 255, 0.88)' : '#F1F5FA',
    placeholder: '#5C6A84',
    tabBackground: isGlass ? 'rgba(255, 255, 255, 0.86)' : '#FFFFFF',
    modalBackground: isGlass ? 'rgba(255, 255, 255, 0.95)' : '#FFFFFF',
    modalBackdrop: 'rgba(15, 23, 42, 0.36)',
    danger: '#C62828',
    dangerSoft: 'rgba(220, 38, 38, 0.11)',
    success: '#047857',
    successSoft: 'rgba(5, 150, 105, 0.11)',
    warning: '#A84F06',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
    blurTint: 'light',
    blurIntensity: isGlass ? 48 : 0,
    neonPrimary: '#0284C7',
    neonSecondary: '#6366F1',
    neonStrokeOpacity: isGlass ? 0.16 : 0.09,
    neonGlowOpacity: isGlass ? 0.10 : 0.04,
  };
}