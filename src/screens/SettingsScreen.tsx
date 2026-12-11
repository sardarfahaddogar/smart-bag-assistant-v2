import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useTheme } from '../context/AppContext';
import { useBackupTools } from '../context/BackupTools';
import { useNav } from '../context/NavContext';
import { useNotif } from '../context/NotificationCoordinator';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Button, ChipRow, Field, InlineMessage, Label, SegmentedControl } from '../components/FormBits';
import { GlassCard } from '../components/GlassCard';
import { ScreenHeader } from '../components/ScreenHeader';
import { TimePickerModal } from '../components/TimeControls';
import { ThemeMode, SurfaceAppearance } from '../types';
import { to12Hour } from '../logic/time';
import { RADII } from '../theme';
import { DEFAULT_MODEL, GeminiError, resolveModel, verifyApiKey } from '../services/gemini';
import { validateKeyFormat } from '../services/secureKey';

const MINUTES = [
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '60', label: '1 hour' },
];

type KeyMsg = { tone: 'error' | 'success' | 'info'; text: string; canSaveAnyway?: boolean } | null;

export const SettingsScreen: React.FC = () => {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, problems, keyStatus, saveGeminiKey, removeGeminiKey } = useApp();
  const { permission: notificationPermission, requestAccess: requestNotificationPermission, info: notifInfo, sendTest } = useNotif();
  const { resetEverything } = useBackupTools();
  const { closePage } = useNav();

  const [timeTarget, setTimeTarget] = useState<'morning' | 'evening' | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [modelDraft, setModelDraft] = useState(settings.geminiModel);
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyMsg, setKeyMsg] = useState<KeyMsg>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => { setModelDraft(settings.geminiModel); }, [settings.geminiModel]);

  const granted = notificationPermission === 'granted';
  const switchProps = { trackColor: { false: p.borderStrong, true: p.accent }, thumbColor: '#FFFFFF', ios_backgroundColor: p.borderStrong } as const;

  const saveKey = async (verify: boolean) => {
    const v = validateKeyFormat(keyDraft);
    if (!v.ok) { setKeyMsg({ tone: 'error', text: v.problem ?? 'Check the key.' }); return; }
    setKeyBusy(true);
    setKeyMsg(null);
    try {
      const model = modelDraft.trim() || settings.geminiModel;
      if (verify) await verifyApiKey(v.key, model);
      await saveGeminiKey(v.key);
      if (modelDraft.trim() !== settings.geminiModel) updateSettings({ geminiModel: modelDraft.trim() });
      setKeyDraft('');
      setShowKey(false);
      setKeyMsg({ tone: 'success', text: verify ? 'Key verified and saved securely on this device.' : 'Key saved securely (not verified).' });
    } catch (e) {
      if (e instanceof GeminiError) {
        setKeyMsg({ tone: 'error', text: e.message, canSaveAnyway: e.retryable });
      } else {
        setKeyMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Could not save the key.' });
      }
    } finally {
      setKeyBusy(false);
    }
  };

  const removeKey = () => {
    Alert.alert('Remove API key?', 'Gemini features will stop working until you add a key again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void removeGeminiKey().then(() => setKeyMsg({ tone: 'info', text: 'Key removed.' })); } },
    ]);
  };

  const test = async () => {
    setTestMsg(null);
    try {
      await sendTest();
      setTestMsg('Sent — it should appear in about 2 seconds. Lock the screen or leave the app to see the banner.');
    } catch {
      setTestMsg('Could not schedule the test notification.');
    }
  };

  const confirmReset = () => {
    Alert.alert('Erase all data?', 'This deletes your timetable, routine tasks, reminders and settings from this device. Your API key is kept.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Erase everything', style: 'destructive', onPress: () => { void resetEverything(); } },
    ]);
  };

  const keyLabel = keyStatus === 'saved' ? 'API key saved securely on this device' : keyStatus === 'env' ? 'Using the key from your .env file (development)' : 'No API key set';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <ScreenHeader title="Settings" onBack={closePage} />

        {problems.length > 0 ? <InlineMessage tone="warning">{problems.join(' ')}</InlineMessage> : null}

        <GlassCard style={styles.gap}>
          <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Appearance</Text>
          <Label>THEME</Label>
          <SegmentedControl<ThemeMode>
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]}
          />
          <Label>SURFACE STYLE</Label>
          <SegmentedControl<SurfaceAppearance>
            value={settings.surfaceAppearance}
            onChange={(surfaceAppearance) => updateSettings({ surfaceAppearance })}
            options={[{ value: 'glass', label: 'Glass' }, { value: 'solid', label: 'Solid' }]}
          />
        </GlassCard>

        <GlassCard style={styles.gap}>
          <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Notifications</Text>
          {granted ? (
            <InlineMessage tone="success">Notifications are allowed.</InlineMessage>
          ) : (
            <View style={styles.gap}>
              <InlineMessage tone="warning">
                {notificationPermission === 'denied' ? 'Notifications are turned off for this app, so no alerts will arrive.' : 'Allow notifications to receive class and reminder alerts.'}
              </InlineMessage>
              <Button
                label={notificationPermission === 'denied' ? 'Open iPhone Settings' : 'Allow notifications'}
                onPress={() => { void requestNotificationPermission(); }}
              />
            </View>
          )}

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: p.textPrimary }]}>Morning bag check</Text>
              <Text style={[styles.rowSub, { color: p.textSecondary }]}>Lists today’s classes (only on days that have classes)</Text>
            </View>
            <Switch {...switchProps} value={settings.morningBagAlertEnabled} onValueChange={(v) => updateSettings({ morningBagAlertEnabled: v })} accessibilityLabel="Morning bag check" />
          </View>
          <TimeRow label="Time" value={settings.morningBagTime} onPress={() => setTimeTarget('morning')} />

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: p.textPrimary }]}>Evening prep</Text>
              <Text style={[styles.rowSub, { color: p.textSecondary }]}>Lists tomorrow’s classes</Text>
            </View>
            <Switch {...switchProps} value={settings.eveningPrepEnabled} onValueChange={(v) => updateSettings({ eveningPrepEnabled: v })} accessibilityLabel="Evening prep" />
          </View>
          <TimeRow label="Time" value={settings.eveningPrepTime} onPress={() => setTimeTarget('evening')} />

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: p.textPrimary }]}>Class reminders</Text>
              <Text style={[styles.rowSub, { color: p.textSecondary }]}>A heads-up before each class starts</Text>
            </View>
            <Switch {...switchProps} value={settings.lectureReminderEnabled} onValueChange={(v) => updateSettings({ lectureReminderEnabled: v })} accessibilityLabel="Class reminders" />
          </View>
          {settings.lectureReminderEnabled ? (
            <View style={styles.gap}>
              <Label>REMIND ME BEFORE CLASS</Label>
              <ChipRow options={MINUTES} value={String(settings.lectureReminderMinutesBefore)} onChange={(v) => updateSettings({ lectureReminderMinutesBefore: Number(v) })} />
            </View>
          ) : null}

          {notifInfo ? (
            <Text style={[styles.rowSub, { color: p.textSecondary }]}>{notifInfo.scheduled} alert{notifInfo.scheduled === 1 ? '' : 's'} scheduled.</Text>
          ) : null}
          {notifInfo && notifInfo.dropped > 0 ? (
            <InlineMessage tone="warning">iPhone allows about 64 scheduled alerts. {notifInfo.dropped} lower-priority alert{notifInfo.dropped === 1 ? ' was' : 's were'} left out (class reminders go first). Turn off class reminders or remove some tasks to fit everything.</InlineMessage>
          ) : null}
          {notifInfo && notifInfo.failed > 0 ? <InlineMessage tone="error">{notifInfo.failed} alert{notifInfo.failed === 1 ? '' : 's'} could not be scheduled.</InlineMessage> : null}

          <Button label="Send test notification" variant="secondary" disabled={!granted} onPress={test} />
          {testMsg ? <Text style={[styles.rowSub, { color: p.textSecondary }]}>{testMsg}</Text> : null}
        </GlassCard>

        <GlassCard style={styles.gap}>
          <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Gemini (timetable scan & smart add)</Text>
          <InlineMessage tone={keyStatus === 'none' ? 'warning' : 'success'}>{keyLabel}</InlineMessage>
          <View>
            <Field
              label={keyStatus === 'saved' ? 'REPLACE API KEY' : 'API KEY'}
              value={keyDraft}
              onChangeText={(t) => { setKeyDraft(t); setKeyMsg(null); }}
              placeholder="Paste key from Google AI Studio"
              secureTextEntry={!showKey}
              autoCapitalize="none"
            />
            <AnimatedPressable onPress={() => setShowKey((s) => !s)} style={styles.showBtn} accessibilityLabel={showKey ? 'Hide key' : 'Show key'}>
              <Text style={[styles.showText, { color: p.accent }]}>{showKey ? 'Hide' : 'Show'}</Text>
            </AnimatedPressable>
          </View>
          <Field
            label="MODEL"
            value={modelDraft}
            onChangeText={setModelDraft}
            placeholder={DEFAULT_MODEL}
            autoCapitalize="none"
          />
          <Text style={[styles.rowSub, { color: p.textMuted }]}>Leave empty to use {resolveModel('')}. Stored in the iOS Keychain, never in plain text.</Text>
          <View style={styles.row}>
            <Button label="Save & verify" loading={keyBusy} disabled={!keyDraft.trim()} onPress={() => saveKey(true)} style={styles.flex} />
            {keyStatus === 'saved' ? <Button label="Remove key" variant="danger" disabled={keyBusy} onPress={removeKey} style={styles.flex} /> : null}
          </View>
          {modelDraft.trim() !== settings.geminiModel ? (
            <Button label="Save model only" variant="secondary" onPress={() => updateSettings({ geminiModel: modelDraft.trim() })} />
          ) : null}
          {keyMsg ? <InlineMessage tone={keyMsg.tone}>{keyMsg.text}</InlineMessage> : null}
          {keyMsg?.canSaveAnyway ? <Button label="Save key without verifying" variant="secondary" disabled={keyBusy} onPress={() => saveKey(false)} /> : null}
        </GlassCard>

        <GlassCard style={styles.gap}>
          <Text style={[styles.cardTitle, { color: p.textPrimary }]}>Data</Text>
          <Button label="Erase all app data" variant="danger" onPress={confirmReset} />
        </GlassCard>

        <View style={styles.credit}>
          <Text style={[styles.creditTitle, { color: p.textPrimary }]}>SMART BAG ASSISTANT</Text>
          <Text style={[styles.creditSub, { color: p.textSecondary }]}>Developed by Fahad Mehmood Dogar</Text>
        </View>
      </ScrollView>

      <TimePickerModal
        visible={timeTarget !== null}
        title={timeTarget === 'morning' ? 'Morning alert time' : 'Evening alert time'}
        value={timeTarget === 'evening' ? settings.eveningPrepTime : settings.morningBagTime}
        onClose={() => setTimeTarget(null)}
        onConfirm={(t) => updateSettings(timeTarget === 'evening' ? { eveningPrepTime: t } : { morningBagTime: t })}
      />
    </View>
  );
};

const TimeRow: React.FC<{ label: string; value: string; onPress: () => void }> = ({ label, value, onPress }) => {
  const p = useTheme();
  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityLabel={`${label}: ${to12Hour(value)}. Tap to change`}
      style={[styles.timeRow, { backgroundColor: p.inputBackground, borderColor: p.border }]}
    >
      <Text style={[styles.rowSub, { color: p.textSecondary }]}>{label}</Text>
      <Text style={[styles.timeValue, { color: p.textPrimary }]}>{to12Hour(value)}</Text>
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 18, gap: 14 },
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  rowTitle: { fontSize: 16, fontWeight: '800' },
  rowSub: { fontSize: 13, lineHeight: 18 },
  timeRow: { minHeight: 48, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeValue: { fontSize: 16, fontWeight: '800' },
  showBtn: { position: 'absolute', right: 6, bottom: 2, minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
  showText: { fontSize: 14, fontWeight: '800' },
  credit: { alignItems: 'center', gap: 4, paddingVertical: 14 },
  creditTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 2 },
  creditSub: { fontSize: 13 },
});
