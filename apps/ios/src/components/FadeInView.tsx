import React, { useEffect, useRef } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { motion } from "../theme";

type FadeInViewProps = {
  children: React.ReactNode;

  delay?: number;
  style?: StyleProp<ViewStyle>;

  translateY?: number;
};

export function FadeInView({ children, delay = 0, style, translateY = 10 }: FadeInViewProps) {
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const ty = useRef(new Animated.Value(reduce ? 0 : translateY)).current;

  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      ty.setValue(0);
      return;
    }
    opacity.setValue(0);
    ty.setValue(translateY);
    Animated.parallel([
    Animated.timing(opacity, {
      toValue: 1,
      duration: motion.durationMd,
      delay,
      useNativeDriver: true
    }),
    Animated.spring(ty, {
      toValue: 0,
      delay,
      useNativeDriver: true,
      friction: 12,
      tension: 120
    })]
    ).start();
  }, [reduce, delay, opacity, ty, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY: ty }] }, style]}>{children}</Animated.View>);

}