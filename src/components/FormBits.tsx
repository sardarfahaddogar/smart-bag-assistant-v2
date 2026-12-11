import React from 'react';
import { ActivityIndicator, KeyboardTypeOptions, StyleProp, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';

export const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const p = useTheme();
  return <Text style={[styles.label, { color: p.textSecondary }]}>{children}</Text>;
};

interface FieldProps {
  label?: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  error?: boolean;
  secureTextEntry?: boolean;
  style?: StyleProp<ViewStyle>;
  maxLength?: number;
  editable?: boolean;
}

export const Field: React.FC<FieldProps> = ({ label, error, style, multiline, ...rest }) => {
  const p = useTheme();
  return (
    <View style={style}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        {...rest}
        multiline={multiline}
        placeholderTextColor={p.placeholder}
        selectionColor={p.accent}
        keyboardAppearance={p.isDark ? 'dark' : 'light'}
        style={[
          styles.input,
          multiline && styles.multiline,
          { backgroundColor: p.inputBackground, color: p.textPrimary, borderColor: error ? p.danger : p.border },
        ]}
      />
    </View>
  );
};

interface Option<T extends string> { value: T; label: string }

export const SegmentedControl = <T extends string>({
  options, value, onChange,
}: { options: Array<Option<T>>; value: T; onChange: (v: T) => void }) => {
  const p = useTheme();
  return (
    <View style={[styles.segRow, { backgroundColor: p.inputBackground, borderColor: p.border }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <AnimatedPressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityState={{ selected: active }}
            style={[styles.segBtn, active && { backgroundColor: p.accent }]}
          >
            <Text style={[styles.segText, { color: active ? p.accentText : p.textSecondary }]}>{o.label}</Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
};

export const ChipRow = <T extends string>({
  options, value, onChange,
}: { options: Array<Option<T>>; value: T | null; onChange: (v: T) => void }) => {
  const p = useTheme();
  return (
    <View style={styles.chipRow}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <AnimatedPressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityState={{ selected: active }}
            style={[
              styles.chip,
              { borderColor: active ? p.accent : p.border, backgroundColor: active ? p.accentSoft : p.inputBackground },
            ]}
          >
            <Text style={[styles.chipText, { color: active ? p.accent : p.textSecondary }]}>{o.label}</Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
};

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const Button: React.FC<ButtonProps> = ({ label, onPress, variant = 'primary', disabled, loading, icon, style }) => {
  const p = useTheme();
  const bg = variant === 'primary' ? p.accent : variant === 'danger' ? p.dangerSoft : p.inputBackground;
  const fg = variant === 'primary' ? p.accentText : variant === 'danger' ? p.danger : p.textPrimary;
  const border = variant === 'primary' ? p.accent : variant === 'danger' ? p.danger : p.border;
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={label}
      style={[styles.btn, { backgroundColor: bg, borderColor: border }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon}
      <Text style={[styles.btnText, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</Text>
    </AnimatedPressable>
  );
};

export const InlineMessage: React.FC<{ tone: 'error' | 'info' | 'success' | 'warning'; children: React.ReactNode }> = ({ tone, children }) => {
  const p = useTheme();
  const map = {
    error: [p.dangerSoft, p.danger],
    info: [p.accentSoft, p.accent],
    success: [p.successSoft, p.success],
    warning: [p.warningSoft, p.warning],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.msg, { backgroundColor: bg, borderColor: fg }]}>
      <Text style={[styles.msgText, { color: p.textPrimary }]}>{children}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, letterSpacing: 0.3 },
  input: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 46 },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  segRow: { flexDirection: 'row', borderWidth: 1, borderRadius: RADII.md, padding: 3, gap: 3 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: RADII.sm, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: RADII.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700' },
  btn: { minHeight: 46, borderRadius: RADII.md, borderWidth: 1, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 15, fontWeight: '800' },
  msg: { borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  msgText: { fontSize: 13, lineHeight: 19 },
});
