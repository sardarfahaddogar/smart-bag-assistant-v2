import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useHealth } from '../context/HealthContext';
import { Field, InlineMessage, Label } from '../components/FormBits';
import { GlassCard } from '../components/GlassCard';
import { NumberBox } from '../components/NumberBox';
import { PageShell } from '../components/PageShell';

export const ProfilePage: React.FC = () => {
  const { profile, updateProfile } = useHealth();
  return (
    <PageShell title="Profile" subtitle="Your personal details (kept on this device and in your backups)">
      <GlassCard style={styles.gap}>
        <Field label="NAME" value={profile.name} onChangeText={(t) => updateProfile({ name: t })} placeholder="Your name" autoCapitalize="words" />
        <View style={styles.row}>
          <View style={styles.flex}><Label>AGE</Label><NumberBox value={profile.age} onChange={(n) => updateProfile({ age: n })} suffix="yrs" /></View>
          <View style={styles.flex}><Label>HEIGHT</Label><NumberBox value={profile.heightCm} onChange={(n) => updateProfile({ heightCm: n })} suffix="cm" /></View>
        </View>
        <View><Label>GOAL WEIGHT</Label><NumberBox value={profile.goalWeightKg} onChange={(n) => updateProfile({ goalWeightKg: n })} suffix="kg" /></View>
        <Field label="NOTES (goals, injuries, anything useful)" value={profile.notes} onChangeText={(t) => updateProfile({ notes: t })} multiline placeholder="e.g. Left shoulder is sensitive" />
      </GlassCard>
      <InlineMessage tone="info">All weights are in kg and lengths in cm. Your name appears on the PDF report.</InlineMessage>
    </PageShell>
  );
};
const styles = StyleSheet.create({ gap: { gap: 12 }, row: { flexDirection: 'row', gap: 10 }, flex: { flex: 1 } });
