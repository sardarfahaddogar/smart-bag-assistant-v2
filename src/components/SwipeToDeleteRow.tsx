import React, { useCallback, useMemo } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Trash2 } from 'lucide-react-native';
import { useTheme } from '../context/AppContext';
import { RADII } from '../theme';
import { AnimatedPressable } from './AnimatedPressable';

const ACTION_WIDTH = 84;

interface Props {
  children: React.ReactNode;
  onDelete: () => void;
  itemName: string;
}

/** Swipe left to reveal Delete; deleting always asks for confirmation. Gesture callbacks run on the JS thread (no worklet bridges). */
export const SwipeToDeleteRow: React.FC<Props> = ({ children, onDelete, itemName }) => {
  const p = useTheme();
  const tx = useSharedValue(0);
  const start = useSharedValue(0);

  const confirm = useCallback(() => {
    Alert.alert(`Delete “${itemName}”?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel', onPress: () => { tx.value = withTiming(0, { duration: 160 }); } },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
  }, [itemName, onDelete, tx]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-14, 14])
        .failOffsetY([-12, 12])
        .onStart(() => { start.value = tx.value; })
        .onUpdate((e) => {
          tx.value = Math.min(0, Math.max(-ACTION_WIDTH * 1.6, start.value + e.translationX));
        })
        .onEnd(() => {
          if (tx.value < -ACTION_WIDTH * 1.35) {
            tx.value = withTiming(0, { duration: 160 });
            confirm();
          } else if (tx.value < -ACTION_WIDTH * 0.5) {
            tx.value = withSpring(-ACTION_WIDTH, { damping: 22, stiffness: 240 });
          } else {
            tx.value = withSpring(0, { damping: 22, stiffness: 240 });
          }
        }),
    [confirm, start, tx]
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const actionStyle = useAnimatedStyle(() => ({ opacity: tx.value < -6 ? 1 : 0 }));

  return (
    <View>
      <Animated.View style={[styles.action, actionStyle]}>
        <AnimatedPressable
          onPress={confirm}
          accessibilityLabel={`Delete ${itemName}`}
          style={[styles.actionBtn, { backgroundColor: p.dangerSoft, borderColor: p.danger }]}
        >
          <Trash2 size={20} color={p.danger} />
        </AnimatedPressable>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={rowStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  action: { position: 'absolute', right: 0, top: 0, bottom: 0, width: ACTION_WIDTH, justifyContent: 'center', alignItems: 'flex-end' },
  actionBtn: { width: ACTION_WIDTH - 12, height: '100%', borderRadius: RADII.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
