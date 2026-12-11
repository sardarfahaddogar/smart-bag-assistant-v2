import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/AppContext';
import { RADII, SPACING } from '../theme';

interface Props {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padding?: number;
}

/**
 * Cheap "glass": a translucent fill + hairline border. Real blur is only used for the tab bar and modals,
 * because one BlurView per list card was a major cost on an iPhone 11.
 */
export const GlassCard: React.FC<Props> = ({ children, style, padding = SPACING.lg }) => {
  const p = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: p.surface, borderColor: p.border, padding },
        !p.isDark && styles.lightShadow,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: RADII.lg, borderWidth: 1 },
  lightShadow: {
    shadowColor: '#0B1220',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
});
