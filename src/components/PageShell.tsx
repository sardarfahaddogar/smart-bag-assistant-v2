import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNav } from '../context/NavContext';
import { ScreenHeader } from './ScreenHeader';

/** Full-screen sub page opened from the sidebar (Profile, Backup, Report). */
export const PageShell: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({ title, subtitle, children }) => {
  const insets = useSafeAreaInsets();
  const { closePage } = useNav();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <ScreenHeader title={title} subtitle={subtitle} onBack={closePage} />
        {children}
      </ScrollView>
    </View>
  );
};
const styles = StyleSheet.create({ screen: { flex: 1 }, content: { paddingHorizontal: 18, gap: 12 } });
