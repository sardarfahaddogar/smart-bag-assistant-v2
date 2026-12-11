import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { AnimatedPressable } from './AnimatedPressable';

/** A "Hide keyboard" pill that floats just above the keyboard whenever it is open (also mounted inside every modal). */
export const KeyboardDismissButton: React.FC = () => {
  const p = useTheme();
  const [h, setH] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setH(e.endCoordinates.height));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  if (!h) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.wrap, { paddingBottom: h + 8 }]}>
      <AnimatedPressable onPress={() => Keyboard.dismiss()} accessibilityLabel="Hide keyboard" style={[styles.pill, { backgroundColor: p.accent }]}>
        <ChevronDown size={18} color={p.accentText} />
        <Text style={[styles.text, { color: p.accentText }]}>Hide keyboard</Text>
      </AnimatedPressable>
    </View>
  );
};
const styles = StyleSheet.create({
  wrap: { justifyContent: 'flex-end', alignItems: 'flex-end', paddingRight: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, minHeight: 40, borderRadius: 20 },
  text: { fontSize: 14, fontWeight: '800' },
});
