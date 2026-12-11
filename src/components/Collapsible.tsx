import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';

interface Props { title: string; subtitle?: string; badge?: string; defaultOpen?: boolean; children: React.ReactNode; right?: React.ReactNode }

/** Expandable card section (used everywhere so screens stay short and classified). */
export const Collapsible: React.FC<Props> = ({ title, subtitle, badge, defaultOpen = false, children, right }) => {
  const p = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={[styles.box, { backgroundColor: p.surface, borderColor: p.border }]}>
      <AnimatedPressable onPress={() => setOpen((o) => !o)} haptic={false} scaleTo={0.99} accessibilityState={{ expanded: open }} accessibilityLabel={`${title}. ${open ? 'Collapse' : 'Expand'}`} style={styles.head}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: p.textPrimary }]} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={[styles.sub, { color: p.textSecondary }]} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {badge ? <View style={[styles.badge, { backgroundColor: p.accentSoft }]}><Text style={[styles.badgeText, { color: p.accent }]}>{badge}</Text></View> : null}
        {right}
        {open ? <ChevronDown size={20} color={p.icon} /> : <ChevronRight size={20} color={p.icon} />}
      </AnimatedPressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
};
const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: RADII.lg, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 56 },
  flex: { flex: 1 },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 1 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
});
