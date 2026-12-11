import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../context/AppContext';

/**
 * Reusable, theme-aware, fully symmetrical vector background: nested rounded frames, corner brackets and
 * mirrored accent blocks, with a soft neon glow made from a wider low-opacity stroke (no filters, no animation).
 * It is mounted once at the app root and never remounts on tab changes.
 */
export const NeonBackground: React.FC = React.memo(() => {
  const p = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const cyan = p.neonPrimary;
  const violet = p.neonSecondary;
  const stroke = p.neonStrokeOpacity;

  const o1 = 10;
  const o2 = 20;
  const radial = Math.max(W, H) * 0.55;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={p.background} />
            <Stop offset="1" stopColor={p.backgroundSecondary} />
          </LinearGradient>
          <RadialGradient id="gTop" cx="50%" cy="0%" r="50%">
            <Stop offset="0" stopColor={cyan} stopOpacity={p.isDark ? 0.1 : 0.07} />
            <Stop offset="1" stopColor={cyan} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="gBot" cx="50%" cy="100%" r="50%">
            <Stop offset="0" stopColor={violet} stopOpacity={p.isDark ? 0.1 : 0.06} />
            <Stop offset="1" stopColor={violet} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Rect x={0} y={0} width={W} height={H} fill="url(#bg)" />
        <Rect x={W / 2 - radial} y={-radial} width={radial * 2} height={radial * 1.4} fill="url(#gTop)" />
        <Rect x={W / 2 - radial} y={H - radial * 0.4} width={radial * 2} height={radial * 1.4} fill="url(#gBot)" />

        {/* one faint, calm frame — nothing near the notch or the edges that could clash with content */}
        <Rect x={o1} y={o1} width={W - o1 * 2} height={H - o1 * 2} rx={44} fill="none" stroke={cyan} strokeWidth={1} opacity={stroke * 0.5} />
        <Rect x={o2} y={o2} width={W - o2 * 2} height={H - o2 * 2} rx={34} fill="none" stroke={violet} strokeWidth={1} opacity={stroke * 0.35} />
      </Svg>
    </View>
  );
});
NeonBackground.displayName = 'NeonBackground';
