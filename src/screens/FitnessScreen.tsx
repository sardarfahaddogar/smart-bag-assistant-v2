import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarChart3, CalendarDays, ClipboardList, Dumbbell, HeartPulse, Settings2, Trophy } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useNav } from '../context/NavContext';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { InlineMessage } from '../components/FormBits';
import { TAB_BAR_SPACE } from '../components/FloatingTabBar';
import { ScreenHeader } from '../components/ScreenHeader';
import { todayKey } from '../logic/dates';
import { planDayAt } from '../logic/fitness';
import { isCheckinDue } from '../logic/health';
import { RADII } from '../theme';
import { CheckinView } from './fitness/CheckinView';
import { GymSettingsView } from './fitness/GymSettingsView';
import { HistoryView } from './fitness/HistoryView';
import { PlanView } from './fitness/PlanView';
import { RecordsView } from './fitness/RecordsView';
import { TodayCard } from './fitness/TodayCard';

const TITLES: Record<string, string> = { plan: 'Workout plan', history: 'History & calendar', records: 'Records', checkin: 'Body check-in & photos', settings: 'Gym schedule & alerts' };

export const FitnessScreen: React.FC = () => {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { routes, setRoute, openPage } = useNav();
  const h = useHealth();
  const route = routes.fitness;
  const day = planDayAt(h.fitness);
  const due = isCheckinDue(h.checkins, todayKey());
  const tiles: Array<{ key: string; label: string; hint: string; Icon: typeof Dumbbell; onPress: () => void }> = [
    { key: 'plan', label: 'Workout plan', hint: `${h.fitness.plan.length} day${h.fitness.plan.length === 1 ? '' : 's'}`, Icon: ClipboardList, onPress: () => setRoute('fitness', 'plan') },
    { key: 'history', label: 'History', hint: 'Calendar & sessions', Icon: CalendarDays, onPress: () => setRoute('fitness', 'history') },
    { key: 'records', label: 'Records', hint: 'Personal bests', Icon: Trophy, onPress: () => setRoute('fitness', 'records') },
    { key: 'checkin', label: 'Check-in', hint: due ? 'Due now' : 'Weight, photos', Icon: HeartPulse, onPress: () => setRoute('fitness', 'checkin') },
    { key: 'report', label: 'Monthly report', hint: 'Stats, AI, PDF', Icon: BarChart3, onPress: () => openPage('report') },
    { key: 'settings', label: 'Gym alerts', hint: 'Times & reminders', Icon: Settings2, onPress: () => setRoute('fitness', 'settings') },
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + insets.bottom + 24 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {route === null || !TITLES[route] ? (
          <>
            <ScreenHeader menu title="Fitness" subtitle={day ? `Next session: ${day.title}` : 'Build your workout plan to begin'} />
            {h.problems.length ? <InlineMessage tone="warning">{h.problems.join(' ')}</InlineMessage> : null}
            {due ? <InlineMessage tone="warning">Weekly check-in is due (weight, measurements, photos).</InlineMessage> : null}
            <TodayCard onOpenPlan={() => setRoute('fitness', 'plan')} />
            <View style={styles.grid}>
              {tiles.map(({ key, label, hint, Icon, onPress }) => (
                <AnimatedPressable key={key} onPress={onPress} accessibilityLabel={label} style={[styles.tile, { backgroundColor: p.surface, borderColor: p.border }]}>
                  <View style={[styles.icon, { backgroundColor: p.accentSoft }]}><Icon size={20} color={p.accent} /></View>
                  <Text style={[styles.tileTitle, { color: p.textPrimary }]} numberOfLines={1}>{label}</Text>
                  <Text style={[styles.tileHint, { color: key === 'checkin' && due ? p.warning : p.textSecondary }]} numberOfLines={1}>{hint}</Text>
                </AnimatedPressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <ScreenHeader title={TITLES[route]} onBack={() => setRoute('fitness', null)} />
            {route === 'plan' ? <PlanView /> : route === 'history' ? <HistoryView /> : route === 'records' ? <RecordsView /> : route === 'checkin' ? <CheckinView /> : <GymSettingsView />}
          </>
        )}
      </ScrollView>
    </View>
  );
};
const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { paddingHorizontal: 18, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '47.5%', flexGrow: 1, borderWidth: 1, borderRadius: RADII.lg, padding: 14, gap: 6, minHeight: 104 },
  icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 15, fontWeight: '800' }, tileHint: { fontSize: 12, fontWeight: '600' },
});
