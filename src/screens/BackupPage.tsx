import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/AppContext';
import { useBackupTools } from '../context/BackupTools';
import { useHealth } from '../context/HealthContext';
import { Button, Field, InlineMessage } from '../components/FormBits';
import { GlassCard } from '../components/GlassCard';
import { PageShell } from '../components/PageShell';
import { parseBackup } from '../logic/backup';
import { photoFileName } from '../logic/google';
import { backupToDrive, configuredClientId, DriveError, downloadBackup, downloadPhotoBase64, signedInEmail, signIn, signOut } from '../services/googleDrive';
import { hasPhotoData, loadPhotoData } from '../services/photos';
import { clientIdValid } from '../logic/google';

type Msg = { tone: 'success' | 'error' | 'info'; text: string } | null;
const errText = (e: unknown) => (e instanceof DriveError || e instanceof Error ? e.message : 'Something went wrong.');

export const BackupPage: React.FC = () => {
  const p = useTheme();
  const h = useHealth();
  const { buildJson, restoreJson } = useBackupTools();
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [paste, setPaste] = useState('');
  const configured = clientIdValid(configuredClientId());
  const refresh = useCallback(() => { void signedInEmail().then(setEmail); }, []);
  useEffect(refresh, [refresh]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setMsg(null);
    try { await fn(); } catch (e) { setMsg(e instanceof DriveError && e.kind === 'cancelled' ? { tone: 'info', text: e.message } : { tone: 'error', text: errText(e) }); }
    finally { setBusy(null); refresh(); }
  };

  const doSignIn = () => run('signin', async () => { const r = await signIn(); setMsg({ tone: 'success', text: `Signed in${r.email ? ` as ${r.email}` : ''}.` }); });
  const doSignOut = () => run('signout', async () => { await signOut(); setMsg({ tone: 'info', text: 'Signed out of Google.' }); });
  const doBackup = () => run('backup', async () => {
    const r = await backupToDrive(buildJson(), h.photos.map((ph) => ({ name: photoFileName(ph.id), read: () => loadPhotoData(ph.id) })), (d, t) => setBusy(`backup ${d}/${t}`));
    setMsg({ tone: 'success', text: `Backed up to Google Drive${r.photosUploaded ? ` (${r.photosUploaded} new photo${r.photosUploaded === 1 ? '' : 's'})` : ''}.` });
  });
  const doRestore = () => Alert.alert('Restore from Google Drive?', 'This REPLACES everything on this phone with your last Drive backup.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Restore', style: 'destructive', onPress: () => { void run('restore', async () => {
      const dl = await downloadBackup();
      if (!dl) { setMsg({ tone: 'info', text: 'No backup was found in your Google Drive yet.' }); return; }
      const r = restoreJson(dl.json);
      if (!r.ok) { setMsg({ tone: 'error', text: r.error }); return; }
      let n = 0;
      for (const ph of r.data.photos) {
        if (await hasPhotoData(ph.id)) continue;
        const f = dl.photoFiles.find((x) => x.name === photoFileName(ph.id));
        if (f) { await h.importPhoto(ph, await downloadPhotoBase64(f.id)); setBusy(`restore photos ${++n}`); }
      }
      setMsg({ tone: 'success', text: `Restored${r.exportedAt ? ` backup from ${new Date(r.exportedAt).toLocaleString()}` : ''}${n ? ` and ${n} photos` : ''}.` });
    }); } },
  ]);

  const exportJson = async () => { try { await Share.share({ message: buildJson(), title: 'Smart Bag Assistant backup' }); } catch { setMsg({ tone: 'error', text: 'Could not open the share sheet.' }); } };
  const importJson = () => {
    const parsed = parseBackup(paste);
    if (!parsed.ok) { setMsg({ tone: 'error', text: parsed.error }); return; }
    Alert.alert('Restore this backup?', 'This REPLACES everything on this phone. Photos are not part of the JSON file.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', style: 'destructive', onPress: () => { const r = restoreJson(paste); setMsg(r.ok ? { tone: 'success', text: `Backup restored.${r.warnings.length ? ' ' + r.warnings.join(' ') : ''}` } : { tone: 'error', text: r.error }); if (r.ok) setPaste(''); } },
    ]);
  };

  return (
    <PageShell title="Backup & data" subtitle="Keep your data safe when you change phones">
      {msg ? <InlineMessage tone={msg.tone}>{msg.text}</InlineMessage> : null}
      <GlassCard style={styles.gap}>
        <Text style={[styles.title, { color: p.textPrimary }]}>Google Drive</Text>
        <Text style={{ color: p.textSecondary, fontSize: 13, lineHeight: 19 }}>Saves everything (including progress photos) to a private, hidden app folder in your own Google Drive. Nothing else in your Drive is touched.</Text>
        {!configured ? <InlineMessage tone="warning">Not configured yet: add your Google iOS client ID and rebuild the app (README → “Google Drive backup”). Until then use the JSON backup below.</InlineMessage> : null}
        <InlineMessage tone={email ? 'success' : 'info'}>{email ? `Signed in: ${email}` : 'Not signed in.'}</InlineMessage>
        {!email ? <Button label="Sign in with Google" loading={busy === 'signin'} disabled={!configured || !!busy} onPress={doSignIn} />
          : (<>
              <Button label={busy?.startsWith('backup') ? `Backing up… ${busy.replace('backup', '').trim()}` : 'Back up now'} loading={!!busy?.startsWith('backup')} disabled={!!busy} onPress={doBackup} />
              <Button label={busy?.startsWith('restore') ? `Restoring… ${busy.replace('restore', '').trim()}` : 'Restore from Drive'} variant="secondary" loading={!!busy?.startsWith('restore')} disabled={!!busy} onPress={doRestore} />
              <Button label="Sign out" variant="secondary" disabled={!!busy} onPress={doSignOut} />
            </>)}
      </GlassCard>
      <GlassCard style={styles.gap}>
        <Text style={[styles.title, { color: p.textPrimary }]}>JSON backup (no account needed)</Text>
        <Text style={{ color: p.textSecondary, fontSize: 13, lineHeight: 19 }}>Export opens the share sheet — save it to Files, Notes or send it to yourself. Photos are not included in JSON.</Text>
        <Button label="Export backup" variant="secondary" onPress={exportJson} />
        <Field label="RESTORE: PASTE BACKUP TEXT" value={paste} onChangeText={setPaste} multiline placeholder='{"app":"smart-bag-assistant", …}' autoCapitalize="none" />
        <Button label="Restore from pasted text" variant="danger" disabled={!paste.trim()} onPress={importJson} />
      </GlassCard>
      <View />
    </PageShell>
  );
};
const styles = StyleSheet.create({ gap: { gap: 10 }, title: { fontSize: 17, fontWeight: '800' } });
