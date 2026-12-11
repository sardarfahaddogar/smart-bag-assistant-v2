import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { CustomReminder } from '../types';
import { formatDateInput, validateReminderForm } from '../logic/reminders';
import { pad2 } from '../logic/time';
import { Button, ChipRow, Field, InlineMessage, Label } from './FormBits';
import { GlassModal } from './GlassModal';
import { TimeField } from './TimeControls';

interface Props {
  visible: boolean;
  onClose: () => void;
  reminder: CustomReminder | null;
  onSave: (r: Omit<CustomReminder, 'id'>, id?: string) => void;
}

const QUICK = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'week', label: 'In 1 week' },
] as const;

export const CustomReminderModal: React.FC<Props> = ({ visible, onClose, reminder, onSave }) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dateText, setDateText] = useState('');
  const [time, setTime] = useState('09:00');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const base = reminder ? new Date(reminder.dateISO) : new Date(Date.now() + 60 * 60 * 1000);
    setTitle(reminder?.title ?? '');
    setNotes(reminder?.notes ?? '');
    setDateText(formatDateInput(base));
    setTime(`${pad2(base.getHours())}:${reminder ? pad2(base.getMinutes()) : '00'}`);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reminder?.id]);

  const quick = (v: (typeof QUICK)[number]['value']) => {
    const d = new Date();
    if (v === 'tomorrow') d.setDate(d.getDate() + 1);
    if (v === 'week') d.setDate(d.getDate() + 7);
    setDateText(formatDateInput(d));
    setError(null);
  };

  const save = () => {
    const res = validateReminderForm({ title, dateText, timeText: time }, new Date(), {
      editingExisting: !!reminder,
      originalISO: reminder?.dateISO,
    });
    if (res.error || !res.date) return setError(res.error ?? 'Check the date and time.');
    onSave({ title: title.trim(), notes: notes.trim() || undefined, dateISO: res.date.toISOString(), enabled: !res.expired }, reminder?.id);
    onClose();
  };

  const expiredEdit = !!reminder && new Date(reminder.dateISO).getTime() <= Date.now();

  return (
    <GlassModal
      visible={visible}
      onClose={onClose}
      title={reminder ? 'Edit reminder' : 'New reminder'}
      subtitle="One-time notification at the chosen date and time."
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label={reminder ? 'Save changes' : 'Add reminder'} onPress={save} style={styles.flex} />
        </>
      }
    >
      {expiredEdit ? <InlineMessage tone="warning">This reminder has already passed. Pick a new future time to switch it on again.</InlineMessage> : null}
      <Field label="TITLE" value={title} onChangeText={setTitle} placeholder="e.g. Submit assignment" error={!!error && !title.trim()} />
      <Label>DATE</Label>
      <ChipRow options={[...QUICK]} value={null} onChange={quick} />
      <Field value={dateText} onChangeText={(t) => { setDateText(t); setError(null); }} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} />
      <TimeField label="TIME" value={time} onChange={setTime} />
      <Field label="NOTES (optional)" value={notes} onChangeText={setNotes} placeholder="Shown in the notification" multiline />
      {error ? <InlineMessage tone="error">{error}</InlineMessage> : null}
    </GlassModal>
  );
};

const styles = StyleSheet.create({ flex: { flex: 1 } });
