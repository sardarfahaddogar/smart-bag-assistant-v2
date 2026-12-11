import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { X } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';
import { KeyboardDismissButton } from './KeyboardDismissButton';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  /** tapping the dimmed area closes the modal (default true) */
  dismissOnBackdrop?: boolean;
}

/**
 * Plain native <Modal>. Visibility is controlled ONLY by the `visible` prop — there is no "keep mounted until an
 * animation callback fires" state, so a missed callback can never leave an invisible full-screen overlay behind.
 * Close paths: X button, backdrop tap, Android hardware back (onRequestClose), and the parent's own buttons.
 */
export const GlassModal: React.FC<Props> = ({ visible, onClose, title, subtitle, children, footer, dismissOnBackdrop = true }) => {
  const p = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait']}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: p.modalBackdrop }]}
          onPress={dismissOnBackdrop ? onClose : undefined}
          accessibilityLabel="Close dialog"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.kav}
        >
          <View style={[styles.card, { backgroundColor: p.modalBackground, borderColor: p.borderStrong }]}>
            {p.isGlass ? <BlurView pointerEvents="none" intensity={p.blurIntensity} tint={p.blurTint} style={StyleSheet.absoluteFill} /> : null}
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: p.textPrimary }]} numberOfLines={2}>{title}</Text>
                {subtitle ? <Text style={[styles.subtitle, { color: p.textSecondary }]}>{subtitle}</Text> : null}
              </View>
              <AnimatedPressable
                onPress={onClose}
                accessibilityLabel="Close"
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: p.inputBackground, borderColor: p.border }]}
              >
                <X size={18} color={p.icon} />
              </AnimatedPressable>
            </View>
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
            {footer ? <View style={[styles.footer, { borderTopColor: p.border }]}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
        <KeyboardDismissButton />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  kav: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 460, maxHeight: '90%', borderRadius: RADII.xl, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 8, gap: 10 },
  headerText: { flex: 1 },
  title: { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3, lineHeight: 18 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: 18, paddingVertical: 10, gap: 14 },
  footer: { flexDirection: 'row', gap: 10, padding: 14, borderTopWidth: StyleSheet.hairlineWidth },
});
