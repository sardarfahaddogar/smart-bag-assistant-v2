import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { RoutineCategory, RoutineTask } from '../types';
import { Button, ChipRow, Field, InlineMessage, Label } from './FormBits';
import { GlassModal } from './GlassModal';
import { TimeField } from './TimeControls';

interface Props {
  visible: boolean;
  onClose: () => void;
  task: RoutineTask | null;
  onSave: (t: Omit<RoutineTask, 'id'>, id?: string) => void;
}

const CATS: Array<{ value: RoutineCategory; label: string }> = [
  { value: 'bag', label: 'Bag' },
  { value: 'study', label: 'Study' },
  { value: 'health', label: 'Health' },
  { value: 'personal', label: 'Personal' },
];

export const RoutineTaskModal: React.FC<Props> = ({ visible, onClose, task, onSave }) => {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('08:00');
  const [category, setCategory] = useState<RoutineCategory>('personal');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle(task?.title ?? '');
    setTime(task?.time ?? '08:00');
    setCategory(task?.category ?? 'personal');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, task?.id]);

  const save = () => {
    if (!title.trim()) return setError('Enter a task name.');
    onSave({ title: title.trim(), time, category, enabled: task?.enabled ?? true, notes: task?.notes }, task?.id);
    onClose();
  };

  return (
    <GlassModal
      visible={visible}
      onClose={onClose}
      title={task ? 'Edit task' : 'Add daily task'}
      subtitle="Repeats every day at the chosen time."
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label={task ? 'Save changes' : 'Add task'} onPress={save} style={styles.flex} />
        </>
      }
    >
      <Field label="TASK" value={title} onChangeText={setTitle} placeholder="e.g. Pack laptop and charger" error={!!error} />
      <TimeField label="TIME" value={time} onChange={setTime} />
      <Label>CATEGORY</Label>
      <ChipRow options={CATS} value={category} onChange={setCategory} />
      {error ? <InlineMessage tone="error">{error}</InlineMessage> : null}
    </GlassModal>
  );
};

const styles = StyleSheet.create({ flex: { flex: 1 } });
