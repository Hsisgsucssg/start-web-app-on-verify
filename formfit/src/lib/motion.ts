import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';
import { motion } from './theme';

/** True when the OS asks for reduced motion; animations should then be skipped, not shortened. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    }
    return false;
  });

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (alive) setReduced(enabled);
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduced(enabled);
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

/**
 * Fade-and-lift entrance for cards. Runs once on mount on the native driver,
 * so it costs nothing on the JS thread while the screen settles.
 */
export function useEntrance(delay = 0) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: motion.enter,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delay, progress, reduced]);

  return {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
      },
    ],
  };
}

/** Springy press feedback shared by every tappable surface. */
export function usePressScale(pressed: boolean) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduced) return;
    Animated.timing(scale, {
      toValue: pressed ? 0.975 : 1,
      duration: motion.press,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [pressed, reduced, scale]);

  return scale;
}

/** Counts a progress bar toward its value; skips to the end when motion is reduced. */
export function useProgress(value: number) {
  const reduced = useReducedMotion();
  const [animated] = useState(() => new Animated.Value(value));

  useEffect(() => {
    if (reduced) {
      animated.setValue(value);
      return;
    }
    Animated.timing(animated, {
      toValue: value,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [animated, reduced, value]);

  return animated;
}
