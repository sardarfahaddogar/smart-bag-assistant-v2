import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/AppContext';
import { fmtNum, parseNum } from '../logic/health';
import { RADII } from '../theme';

interface Props { value: number | null; onChange: (n: number | null) => void; placeholder?: string; suffix?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }

/** Numeric input that keeps what you type (e.g. "62.") while storing a real number. */
export const NumberBox: React.FC<Props> = ({ value, onChange, placeholder, suffix, style, accessibilityLabel }) => {
  const p = useTheme();
  const [text, setText] = useState(fmtNum(value));
  useEffect(() => { if (parseNum(text) !== value && !(text.trim() === '' && value === null)) setText(fmtNum(value)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [value]);
  return (
    <View style={[styles.wrap, { backgroundColor: p.inputBackground, borderColor: p.border }, style]}>
      <TextInput
        value={text}
        onChangeText={(t) => { setText(t); if (t.trim() === '') onChange(null); else { const n = parseNum(t); if (n !== null) onChange(n); } }}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={p.placeholder}
        selectionColor={p.accent}
        keyboardAppearance={p.isDark ? 'dark' : 'light'}
        accessibilityLabel={accessibilityLabel}
        style={[styles.input, { color: p.textPrimary }]}
      />
      {suffix ? <Text style={[styles.suffix, { color: p.textMuted }]}>{suffix}</Text> : null}
    </View>
  );
};
const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADII.sm, paddingHorizontal: 10, minHeight: 42 },
  input: { flex: 1, fontSize: 16, fontWeight: '700', paddingVertical: 8, minWidth: 40 },
  suffix: { fontSize: 12, fontWeight: '700', marginLeft: 4 },
});
