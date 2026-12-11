import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BarChart3, DatabaseBackup, Settings as SettingsIcon, UserRound, X } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { useNav } from '../context/NavContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OverlayPage } from '../types';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';

const ITEMS: Array<{ page: OverlayPage; label: string; hint: string; Icon: typeof SettingsIcon }> = [
  { page: 'profile', label: 'Profile', hint: 'Your personal details', Icon: UserRound },
  { page: 'report', label: 'Monthly report', hint: 'Stats, AI analysis, PDF', Icon: BarChart3 },
  { page: 'backup', label: 'Backup & data', hint: 'Google Drive, JSON export', Icon: DatabaseBackup },
  { page: 'settings', label: 'Settings', hint: 'Theme, alerts, Gemini', Icon: SettingsIcon },
];

/** Sidebar. A plain Modal (visible prop only, no animation callbacks), so it can never get stuck on screen. */
export const DrawerMenu: React.FC = () => {
  const p = useTheme();
  const { drawerOpen, closeDrawer, openPage } = useNav();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={drawerOpen} transparent animationType="fade" statusBarTranslucent supportedOrientations={['portrait']} onRequestClose={closeDrawer}>
      <View style={styles.root}>
        <View style={[styles.panel, { backgroundColor: p.modalBackground, borderColor: p.borderStrong, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: p.textPrimary }]}>SMART BAG</Text>
              <Text style={[styles.title, { color: p.accent }]}>ASSISTANT</Text>
            </View>
            <AnimatedPressable onPress={closeDrawer} accessibilityLabel="Close menu" style={[styles.close, { backgroundColor: p.inputBackground, borderColor: p.border }]}><X size={18} color={p.icon} /></AnimatedPressable>
          </View>
          <View style={styles.items}>
            {ITEMS.map(({ page, label, hint, Icon }) => (
              <AnimatedPressable key={page} onPress={() => openPage(page)} accessibilityLabel={label} style={[styles.item, { backgroundColor: p.surface, borderColor: p.border }]}>
                <View style={[styles.iconBox, { backgroundColor: p.accentSoft }]}><Icon size={20} color={p.accent} /></View>
                <View style={styles.flex}>
                  <Text style={[styles.itemTitle, { color: p.textPrimary }]}>{label}</Text>
                  <Text style={[styles.itemHint, { color: p.textSecondary }]}>{hint}</Text>
                </View>
              </AnimatedPressable>
            ))}
          </View>
          <Text style={[styles.credit, { color: p.textMuted }]}>Developed by Fahad Mehmood Dogar</Text>
        </View>
        <Pressable style={[styles.backdrop, { backgroundColor: p.modalBackdrop }]} onPress={closeDrawer} accessibilityLabel="Close menu" />
      </View>
    </Modal>
  );
};
const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  flex: { flex: 1 },
  panel: { width: '80%', maxWidth: 330, borderRightWidth: 1, paddingHorizontal: 16, gap: 18 },
  backdrop: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: 2 },
  close: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  items: { gap: 10, flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: RADII.lg, borderWidth: 1 },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontSize: 16, fontWeight: '800' },
  itemHint: { fontSize: 12, marginTop: 1 },
  credit: { fontSize: 12, textAlign: 'center' },
});
