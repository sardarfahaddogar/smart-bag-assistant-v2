import React, { useEffect, useRef, useState } from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { AppProvider, useApp, useTheme } from './src/context/AppContext';
import { HealthProvider, useHealth } from './src/context/HealthContext';
import { NavProvider, useNav } from './src/context/NavContext';
import { NotificationCoordinator } from './src/context/NotificationCoordinator';
import { DrawerMenu } from './src/components/DrawerMenu';
import { InlineMessage } from './src/components/FormBits';
import { FloatingTabBar } from './src/components/FloatingTabBar';
import { KeyboardDismissButton } from './src/components/KeyboardDismissButton';
import { NeonBackground } from './src/components/NeonBackground';
import { StartupError } from './src/components/StartupError';
import { SummaryCardModal } from './src/components/SummaryCardModal';
import { BackupPage } from './src/screens/BackupPage';
import { CollegeScreen } from './src/screens/CollegeScreen';
import { DailyFocusScreen } from './src/screens/DailyFocusScreen';
import { FitnessScreen } from './src/screens/FitnessScreen';
import { ProfilePage } from './src/screens/ProfilePage';
import { ReportPage } from './src/screens/ReportPage';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { ActiveTab } from './src/types';

// Keep the NATIVE splash screen (app.json) visible until storage is read AND at least SPLASH_MIN_MS have passed.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
export const SPLASH_MIN_MS = 3000;
const startedAt = Date.now();

/** Screens stay mounted once visited (their state is kept); only the newly shown one fades in. */
const TabPane: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) => {
  const opacity = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (active) { opacity.value = 0.35; opacity.value = withTiming(1, { duration: 160 }); }
  }, [active, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style, { display: active ? 'flex' : 'none' }]} pointerEvents={active ? 'auto' : 'none'}>
      {children}
    </Animated.View>
  );
};

const Shell: React.FC = () => {
  const p = useTheme();
  const app = useApp();
  const health = useHealth();
  const { activeTab, page, card } = useNav();
  const { closeDrawer } = useNav();
  const ready = app.status === 'ready' && health.status === 'ready';
  const failed = app.status === 'error' || health.status === 'error';
  const [visited, setVisited] = useState<Record<ActiveTab, boolean>>({ college: true, focus: false, fitness: false });

  useEffect(() => { setVisited((v) => (v[activeTab] ? v : { ...v, [activeTab]: true })); }, [activeTab]);
  useEffect(() => { if (card) closeDrawer(); }, [card, closeDrawer]);

  useEffect(() => {
    if (!ready && !failed) return;
    const wait = Math.max(0, SPLASH_MIN_MS - (Date.now() - startedAt));
    const t = setTimeout(() => { SplashScreen.hideAsync().catch(() => undefined); }, wait);
    return () => clearTimeout(t);
  }, [ready, failed]);

  return (
    <View style={[styles.root, { backgroundColor: p.background }]}>
      <StatusBar barStyle={p.statusBarStyle} animated />
      <NeonBackground />
      {ready ? (
        <>
          <View style={[styles.stage, page ? styles.hidden : null]}>
            <TabPane active={activeTab === 'college'}>{visited.college ? <CollegeScreen /> : null}</TabPane>
            <TabPane active={activeTab === 'focus'}>{visited.focus ? <DailyFocusScreen /> : null}</TabPane>
            <TabPane active={activeTab === 'fitness'}>{visited.fitness ? <FitnessScreen /> : null}</TabPane>
          </View>
          {page === 'settings' ? <SettingsScreen /> : page === 'profile' ? <ProfilePage /> : page === 'backup' ? <BackupPage /> : page === 'report' ? <ReportPage /> : null}
          {app.persistError ? (
            <View style={styles.toast}>
              <InlineMessage tone="error">{app.persistError} Tap to dismiss.</InlineMessage>
              <Text accessibilityRole="button" onPress={app.clearPersistError} style={StyleSheet.absoluteFill} />
            </View>
          ) : null}
          {page ? null : <FloatingTabBar />}
          <DrawerMenu />
          <SummaryCardModal />
        </>
      ) : failed ? (
        <StartupError message={app.loadError ?? health.loadError ?? 'Unknown error.'} onRetry={() => { app.retryLoad(); health.retry(); }} />
      ) : null}
      <KeyboardDismissButton />
    </View>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <NavProvider>
          <AppProvider>
            <HealthProvider>
              <NotificationCoordinator>
                <Shell />
              </NotificationCoordinator>
            </HealthProvider>
          </AppProvider>
        </NavProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1 },
  hidden: { display: 'none' },
  toast: { position: 'absolute', left: 16, right: 16, top: 54 },
});
