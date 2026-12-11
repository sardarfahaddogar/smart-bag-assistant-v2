import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';

export const StatTile: React.FC<{ value: string | number; label: string; tone?: 'default' | 'good' | 'bad' }> = ({ value, label, tone = 'default' }) => {
  const p = useTheme();
  const color = tone === 'good' ? p.success : tone === 'bad' ? p.danger : p.accent;
  return (
    <View style={[styles.tile, { backgroundColor: p.inputBackground, borderColor: p.border }]}>
      <Text style={[styles.value, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[styles.label, { color: p.textSecondary }]} numberOfLines={1}>{label}</Text>
    </View>
  );
};
export const StatGrid: React.FC<{ children: React.ReactNode }> = ({ children }) => <View style={styles.grid}>{children}</View>;
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '30%', borderWidth: 1, borderRadius: RADII.md, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  value: { fontSize: 22, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '700' },
});
