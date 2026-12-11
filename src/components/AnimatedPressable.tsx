import React from 'react';
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const APressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  haptic?: boolean;
  scaleTo?: number;
}

/**
 * ONE element: the caller's style (flex, width, margin, alignSelf ...) lands on the pressable itself, so layout
 * props like `flex: 1` really work. (The old version put them on an inner view, which broke tab/segment widths.)
 */
export const AnimatedPressable: React.FC<Props> = ({
  style,
  children,
  haptic = true,
  scaleTo = 0.97,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  hitSlop = 6,
  accessibilityRole = 'button',
  ...rest
}) => {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <APressable
      {...rest}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      style={[style, disabled ? { opacity: 0.5 } : null, anim]}
      onPressIn={(e: GestureResponderEvent) => {
        scale.value = withTiming(scaleTo, { duration: 90 });
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        scale.value = withTiming(1, { duration: 140 });
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        if (haptic) {
          try { void Haptics.selectionAsync(); } catch { /* ignore */ }
        }
        onPress?.(e);
      }}
    >
      {children}
    </APressable>
  );
};
