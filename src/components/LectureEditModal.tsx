import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { DAY_SHORT, DAYS_OF_WEEK, DayOfWeek, Lecture } from '../types';
import { LectureInput } from '../logic/timetable';
import { timeToMinutes } from '../logic/time';
import { Button, ChipRow, Field, InlineMessage, Label } from './FormBits';
import { GlassModal } from './GlassModal';
import { TimeField } from './TimeControls';

interface Props {
  visible: boolean;
  onClose: () => void;
  lecture: Lecture | null;
  defaultDay: DayOfWeek;
  onSave: (input: LectureInput, id?: string) => void;
}

const DAY_OPTIONS = DAYS_OF_WEEK.map((d) => ({ value: d, label: DAY_SHORT[d] }));

export const LectureEditModal: React.FC<Props> = ({ visible, onClose, lecture, defaultDay, onSave }) => {
  const [subject, setSubject] = useState('');
  const [room, setRoom] = useState('');
  const [instructor, setInstructor] = useState('');
  const [day, setDay] = useState<DayOfWeek>(defaultDay);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSubject(lecture?.subject ?? '');
    setRoom(lecture?.room ?? '');
    setInstructor(lecture?.instructor ?? '');
    setDay(lecture?.day ?? defaultDay);
    setStart(lecture?.startTime ?? '09:00');
    setEnd(lecture?.endTime ?? '10:00');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, lecture?.id]);

  const save = () => {
    if (!subject.trim()) return setError('Enter the subject name.');
    if (timeToMinutes(end) <= timeToMinutes(start)) return setError('The end time must be after the start time.');
    onSave(
      { day, subject: subject.trim(), startTime: start, endTime: end, room: room.trim() || undefined, instructor: instructor.trim() || undefined, notes: lecture?.notes },
      lecture?.id
    );
    onClose();
  };

  return (
    <GlassModal
      visible={visible}
      onClose={onClose}
      title={lecture ? 'Edit class' : 'Add class'}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label={lecture ? 'Save changes' : 'Add class'} onPress={save} style={styles.flex} />
        </>
      }
    >
      <Field label="SUBJECT" value={subject} onChangeText={setSubject} placeholder="e.g. Physics" autoCapitalize="words" error={!!error && !subject.trim()} />
      <Label>DAY</Label>
      <ChipRow options={DAY_OPTIONS} value={day} onChange={setDay} />
      <TimeField label="STARTS" value={start} onChange={setStart} />
      <TimeField label="ENDS" value={end} onChange={setEnd} />
      <Field label="ROOM (optional)" value={room} onChangeText={setRoom} placeholder="e.g. B-204" />
      <Field label="INSTRUCTOR (optional)" value={instructor} onChangeText={setInstructor} placeholder="e.g. Dr. Ahmed" autoCapitalize="words" />
      {error ? <InlineMessage tone="error">{error}</InlineMessage> : null}
    </GlassModal>
  );
};

const styles = StyleSheet.create({ flex: { flex: 1 } });
