import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { useTheme } from '../context/AppContext';

export const LineChart: React.FC<{ points: Array<{ label: string; value: number }>; unit: string; height?: number }> = ({ points, unit, height = 120 }) => {
  const p = useTheme();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  if (points.length === 0) return <Text style={[styles.empty, { color: p.textSecondary }]}>No data yet.</Text>;
  const vals = points.map((x) => x.value);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const pad = 10;
  const xy = points.map((pt, i) => [pad + (points.length === 1 ? (w - pad * 2) / 2 : (i / (points.length - 1)) * (w - pad * 2)), pad + (1 - (pt.value - min) / span) * (height - pad * 2)] as const);
  return (
    <View onLayout={onLayout}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Line x1={pad} x2={w - pad} y1={height - pad} y2={height - pad} stroke={p.border} strokeWidth={1} />
          {xy.length > 1 ? <Polyline points={xy.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke={p.accent} strokeWidth={2.5} strokeLinejoin="round" /> : null}
          {xy.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4} fill={p.accent} />)}
        </Svg>
      ) : <View style={{ height }} />}
      <View style={styles.axis}>
        <Text style={[styles.tick, { color: p.textMuted }]}>{points[0].label}</Text>
        <Text style={[styles.tick, { color: p.textPrimary }]}>{min === max ? `${min} ${unit}` : `${min}–${max} ${unit}`}</Text>
        <Text style={[styles.tick, { color: p.textMuted }]}>{points[points.length - 1].label}</Text>
      </View>
    </View>
  );
};
const styles = StyleSheet.create({
  empty: { fontSize: 14 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  tick: { fontSize: 11, fontWeight: '700' },
});
