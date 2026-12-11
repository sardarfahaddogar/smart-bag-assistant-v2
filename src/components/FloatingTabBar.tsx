import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, Dumbbell, ListChecks } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { useNav } from '../context/NavContext';
import { ActiveTab } from '../types';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';

const TABS: Array<{ key: ActiveTab; label: string; Icon: typeof BookOpen }> = [
  { key: 'college', label: 'College', Icon: BookOpen },
  { key: 'focus', label: 'Daily Focus', Icon: ListChecks },
  { key: 'fitness', label: 'Fitness', Icon: Dumbbell },
];

export const TAB_BAR_SPACE = 104;

export const FloatingTabBar: React.FC = React.memo(() => {
  const p = useTheme();
  const { activeTab, setActiveTab } = useNav();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 6 }]}>
      <View style={[styles.bar, { backgroundColor: p.tabBackground, borderColor: p.borderStrong }]}>
        {p.isGlass ? <BlurView pointerEvents="none" intensity={p.blurIntensity} tint={p.blurTint} style={StyleSheet.absoluteFill} /> : null}
        <View style={styles.row}>
          {TABS.map(({ key, label, Icon }) => {
            const active = key === activeTab;
            return (
              <AnimatedPressable
                key={key}
                onPress={() => setActiveTab(key)}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                style={[styles.item, active && { backgroundColor: p.accentSoft }]}
              >
                <Icon size={20} color={active ? p.accent : p.textMuted} />
                <Text style={[styles.label, { color: active ? p.accent : p.textMuted }]} numberOfLines={1}>{label}</Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>
    </View>
  );
});
FloatingTabBar.displayName = 'FloatingTabBar';

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16 },
  bar: { width: '100%', maxWidth: 440, borderRadius: RADII.xl, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', padding: 6, gap: 6 },
  item: { flex: 1, minHeight: 54, borderRadius: RADII.lg, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4 },
  label: { fontSize: 12, fontWeight: '800' },
});
