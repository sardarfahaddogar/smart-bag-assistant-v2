import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Menu } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { useNav } from '../context/NavContext';
import { AnimatedPressable } from './AnimatedPressable';

interface Props { title: string; subtitle?: string; menu?: boolean; onBack?: () => void; right?: React.ReactNode }

/** Compact header: ☰ (sidebar) on tab screens, ← on sub pages. */
export const ScreenHeader: React.FC<Props> = ({ title, subtitle, menu, onBack, right }) => {
  const p = useTheme();
  const { openDrawer } = useNav();
  const lead = onBack ? { onPress: onBack, label: 'Back', Icon: ArrowLeft } : menu ? { onPress: openDrawer, label: 'Open menu', Icon: Menu } : null;
  return (
    <View style={styles.row}>
      {lead ? (
        <AnimatedPressable onPress={lead.onPress} accessibilityLabel={lead.label} style={[styles.iconBtn, { backgroundColor: p.surface, borderColor: p.border }]}>
          <lead.Icon size={20} color={p.icon} />
        </AnimatedPressable>
      ) : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: p.textPrimary }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={[styles.sub, { color: p.textSecondary }]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
};
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  iconBtn: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 1 },
});
