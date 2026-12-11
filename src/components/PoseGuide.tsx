import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

type Kind = 'front' | 'side' | 'biceps';
export const poseKind = (pose: string): Kind => (/side/i.test(pose) ? 'side' : /bicep/i.test(pose) ? 'biceps' : 'front');

/** Dashed body outline to line yourself up with (viewBox 200×400, symmetrical). */
export const PoseGuide: React.FC<{ pose: string; color?: string }> = ({ pose, color = 'rgba(255,255,255,0.8)' }) => {
  const k = poseKind(pose);
  const dash = '7 7';
  const common = { fill: 'none', stroke: color, strokeWidth: 2.5, strokeDasharray: dash, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 200 400" preserveAspectRatio="xMidYMid meet">
        <Circle cx={100} cy={46} r={24} {...common} />
        {k === 'front' ? (
          <>
            <Path d="M88 70 L88 84 M112 70 L112 84" {...common} />
            <Path d="M88 84 L46 94 L34 190 M112 84 L154 94 L166 190" {...common} />
            <Path d="M70 92 L74 210 L126 210 L130 92" {...common} />
            <Path d="M74 210 L66 380 M126 210 L134 380" {...common} />
            <Path d="M96 210 L96 380 M104 210 L104 380" {...common} />
          </>
        ) : k === 'biceps' ? (
          <>
            <Path d="M88 70 L88 84 M112 70 L112 84" {...common} />
            <Path d="M88 84 L40 100 L22 70 L40 46 M112 84 L160 100 L178 70 L160 46" {...common} />
            <Path d="M66 94 L76 210 L124 210 L134 94" {...common} />
            <Path d="M76 210 L66 380 M124 210 L134 380 M96 210 L96 380 M104 210 L104 380" {...common} />
          </>
        ) : (
          <>
            <Path d="M94 70 L94 86" {...common} />
            <Path d="M94 86 L130 120 L110 190" {...common} />
            <Path d="M80 90 L84 210 L118 210 L124 100" {...common} />
            <Path d="M84 210 L86 380 M118 210 L112 380" {...common} />
          </>
        )}
      </Svg>
    </View>
  );
};
