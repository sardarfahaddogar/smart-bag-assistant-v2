import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/AppContext';
import { Button } from './FormBits';

export const StartupError: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => {
  const p = useTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: p.textPrimary }]}>Couldn’t load your data</Text>
      <Text style={[styles.text, { color: p.textSecondary }]}>{message}</Text>
      <Text style={[styles.text, { color: p.textSecondary }]}>Your saved timetable and settings were left untouched, and nothing will be overwritten until they load.</Text>
      <Button label="Try again" onPress={onRetry} style={styles.btn} />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  btn: { alignSelf: 'stretch', marginTop: 8 },
});
