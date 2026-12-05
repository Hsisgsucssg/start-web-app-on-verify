import React, { useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  layout,
  radius,
  shadow,
  space,
  type,
  type ColorSchemeName,
  type Palette,
} from '../lib/theme';
import { useTheme, useThemeContext } from '../lib/ThemeProvider';
import { useEntrance, usePressScale, useProgress } from '../lib/motion';

type IconName = React.ComponentProps<typeof Feather>['name'];
type TextVariant = keyof typeof type;
type Tone = 'default' | 'muted' | 'subtle' | 'accent' | 'danger' | 'success' | 'onAccent';

const toneColor: Record<Tone, (p: Palette) => string> = {
  default: (p) => p.text,
  muted: (p) => p.textMuted,
  subtle: (p) => p.textSubtle,
  accent: (p) => p.accent,
  danger: (p) => p.danger,
  success: (p) => p.success,
  onAccent: (p) => p.onAccent,
};

export function AppText({
  variant = 'body',
  tone = 'default',
  style,
  children,
  ...rest
}: {
  variant?: TextVariant;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  children?: React.ReactNode;
} & Omit<React.ComponentProps<typeof Text>, 'style' | 'children'>) {
  const palette = useTheme();
  return (
    <Text
      style={[type[variant], { color: toneColor[tone](palette) }, style]}
      allowFontScaling
      maxFontSizeMultiplier={1.4}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Icon({
  name,
  size = 18,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const palette = useTheme();
  return <Feather name={name} size={size} color={color ?? palette.text} />;
}

export type AppRoute = 'index' | 'presets' | 'history' | 'pdf';

/** Tab route to expo-router path; the Fit screen lives at "/". */
export function pathFor(route: AppRoute): '/' | '/presets' | '/history' | '/pdf' {
  return route === 'index' ? '/' : (`/${route}` as '/presets' | '/history' | '/pdf');
}

/* ------------------------------------------------------------------ layout */

export function Screen({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const palette = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }, style]}>{children}</View>
  );
}

/** Scrollable page body: centres content on tablets, keeps 20 px gutters on phones. */
export function PageScroll({
  children,
  footerSpace = 32,
  refreshControl,
  style,
}: {
  children: React.ReactNode;
  footerSpace?: number;
  refreshControl?: React.ReactElement;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView
      style={[{ flex: 1 }, style]}
      contentContainerStyle={{ paddingBottom: footerSpace, alignItems: 'center' }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    >
      <View style={{ width: '100%', maxWidth: layout.maxWidth, paddingHorizontal: layout.gutter }}>
        {children}
      </View>
    </ScrollView>
  );
}

export function TopBar({
  title,
  subtitle,
  onBack,
  right,
  showThemeToggle = true,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  showThemeToggle?: boolean;
}) {
  const palette = useTheme();
  const { toggle, scheme } = useThemeContext();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: layout.gutter,
        paddingTop: space.md,
        paddingBottom: space.sm,
        width: '100%',
        maxWidth: layout.maxWidth,
        alignSelf: 'center',
      }}
    >
      {onBack ? (
        <IconButton name="chevron-left" label="Go back" onPress={onBack} />
      ) : (
        <View style={{ width: 40 }} />
      )}
      <View style={{ flex: 1 }}>
        <AppText variant="h2" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="meta" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {showThemeToggle ? (
        <IconButton
          name={scheme === 'dark' ? 'sun' : 'moon'}
          label={`Switch to ${scheme === 'dark' ? 'light' : 'dark'} theme`}
          onPress={toggle}
          tint={palette.textMuted}
        />
      ) : null}
    </View>
  );
}

/* ----------------------------------------------------------------- controls */

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  icon,
  iconRight,
  fullWidth,
  accessibilityHint,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
}) {
  const palette = useTheme();
  const [pressed, setPressed] = useState(false);
  const scale = usePressScale(pressed);
  const isDisabled = Boolean(disabled) || Boolean(loading);

  const fill =
    variant === 'primary'
      ? palette.accent
      : variant === 'danger'
        ? palette.dangerSoft
        : variant === 'secondary'
          ? palette.surfaceAlt
          : 'transparent';
  const ink =
    variant === 'primary'
      ? palette.onAccent
      : variant === 'danger'
        ? palette.danger
        : variant === 'secondary'
          ? palette.text
          : palette.textMuted;
  const border =
    variant === 'secondary' ? palette.border : variant === 'danger' ? palette.danger : 'transparent';

  return (
    <Animated.View style={[{ transform: [{ scale }] }, fullWidth && { width: '100%' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
        disabled={isDisabled}
        testID={testID}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={() => [
          {
            minHeight: layout.touchTarget,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.sm,
            paddingHorizontal: size === 'sm' ? space.lg : space.xl,
            paddingVertical: size === 'sm' ? space.sm : space.md,
            borderRadius: radius.md,
            backgroundColor: fill,
            borderWidth: variant === 'ghost' ? 0 : 1,
            borderColor: isDisabled ? palette.border : border,
            opacity: isDisabled ? 0.5 : 1,
          },
          variant === 'primary' && !isDisabled ? { ...shadow.card, shadowOpacity: 0 } : null,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={ink} />
        ) : icon ? (
          <Feather name={icon} size={17} color={ink} />
        ) : null}
        <AppText
          variant={size === 'sm' ? 'metaStrong' : 'title'}
          style={{ color: ink, fontFamily: type.title.fontFamily }}
        >
          {label}
        </AppText>
        {iconRight && !loading ? <Feather name={iconRight} size={17} color={ink} /> : null}
      </Pressable>
    </Animated.View>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  disabled,
  tint,
  size = 42,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tint?: string;
  size?: number;
}) {
  const palette = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: Math.max(size, layout.touchTarget),
          height: Math.max(size, layout.touchTarget),
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? palette.surfaceAlt : 'transparent',
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Feather name={name} size={19} color={tint ?? palette.text} />
    </Pressable>
  );
}

export function Card({
  children,
  style,
  padded = true,
  tone = 'surface',
  animate = false,
  delay = 0,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: 'surface' | 'alt' | 'accent';
  animate?: boolean;
  delay?: number;
}) {
  const palette = useTheme();
  const entrance = useEntrance(delay);
  const background =
    tone === 'alt' ? palette.surfaceAlt : tone === 'accent' ? palette.accentSoft : palette.surface;
  const content = (
    <View
      style={[
        {
          backgroundColor: background,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: tone === 'accent' ? palette.accent : palette.border,
          padding: padded ? space.xl : 0,
          ...shadow.card,
          shadowColor: palette.shadow,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
  return animate ? <Animated.View style={entrance}>{content}</Animated.View> : content;
}

export function SectionHeading({
  title,
  action,
  hint,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  hint?: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: space.md,
        marginTop: space.xxl,
        marginBottom: space.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="micro" tone="muted">
          {title}
        </AppText>
        {hint ? (
          <AppText variant="meta" tone="muted" style={{ marginTop: space.xxs }}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          onPress={action.onPress}
          style={{ minHeight: layout.touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="metaStrong" tone="accent">
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  testID?: string;
}) {
  const palette = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      testID={testID}
      style={() => [
        {
          minHeight: 40,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs + 2,
          paddingHorizontal: space.lg,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: selected ? palette.accent : palette.border,
          backgroundColor: selected ? palette.accentSoft : palette.surface,
        },
      ]}
    >
      {icon ? <Feather name={icon} size={14} color={selected ? palette.accentInk : palette.textMuted} /> : null}
      <AppText variant="metaStrong" tone={selected ? 'accent' : 'muted'}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const palette = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        backgroundColor: palette.surfaceAlt,
        borderRadius: radius.md,
        padding: 3,
        gap: 3,
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={() => [
              {
                flex: 1,
                minHeight: 38,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.sm,
                backgroundColor: active ? palette.surface : 'transparent',
                ...(active ? shadow.card : null),
                shadowColor: palette.shadow,
              },
            ]}
          >
            <AppText variant="metaStrong" tone={active ? 'default' : 'muted'}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({
  label,
  hint,
  error,
  suffix,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string;
  suffix?: string;
} & TextInputProps) {
  const palette = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="metaStrong" tone="muted">
        {label}
      </AppText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: error ? palette.danger : focused ? palette.accent : palette.border,
          borderRadius: radius.md,
          backgroundColor: palette.surface,
          paddingHorizontal: space.lg,
          minHeight: layout.touchTarget,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={palette.textSubtle}
          selectionColor={palette.accent}
          style={[
            type.body,
            { flex: 1, color: palette.text, paddingVertical: space.md, outlineStyle: 'none' } as unknown as TextStyle,
          ]}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          {...input}
        />
        {suffix ? (
          <AppText variant="meta" tone="subtle">
            {suffix}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="meta" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="meta" tone="subtle">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function ProgressBar({
  value,
  label,
  tone = 'accent',
}: {
  value: number;
  label?: string;
  tone?: 'accent' | 'danger';
}) {
  const palette = useTheme();
  const width = useProgress(Math.max(0, Math.min(1, value)));
  return (
    <View style={{ gap: space.xs }}>
      {label ? (
        <AppText variant="meta" tone="muted" accessibilityLabel={`${label} progress`}>
          {label}
        </AppText>
      ) : null}
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.max(0, Math.min(1, value)) * 100) }}
        style={{ height: 8, borderRadius: radius.pill, backgroundColor: palette.surfaceAlt, overflow: 'hidden' }}
      >
        <Animated.View
          style={{
            height: '100%',
            borderRadius: radius.pill,
            backgroundColor: tone === 'danger' ? palette.danger : palette.accent,
            width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          }}
        />
      </View>
    </View>
  );
}

/**
 * Measured-capacity meter: shows how much of a size limit the result takes.
 * The marker line is the limit; the bar turns danger when it is exceeded.
 */
export function CapacityMeter({
  used,
  limit,
  label,
}: {
  used: number;
  limit: number;
  label: string;
}) {
  const palette = useTheme();
  const ratio = limit > 0 ? used / limit : 0;
  const over = ratio > 1;
  return (
    <View style={{ gap: space.xs }}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
        style={{ height: 10, borderRadius: radius.pill, backgroundColor: palette.surfaceAlt, overflow: 'hidden' }}
      >
        <View
          style={{
            width: `${Math.min(100, Math.round(ratio * 100))}%`,
            height: '100%',
            borderRadius: radius.pill,
            backgroundColor: over ? palette.danger : palette.accent,
          }}
        />
      </View>
      <AppText variant="meta" tone={over ? 'danger' : 'muted'}>
        {label}
      </AppText>
    </View>
  );
}

export function Notice({
  tone,
  title,
  detail,
  action,
}: {
  tone: 'error' | 'success' | 'info';
  title: string;
  detail?: string;
  action?: { label: string; onPress: () => void };
}) {
  const palette = useTheme();
  const color = tone === 'error' ? palette.danger : tone === 'success' ? palette.success : palette.textMuted;
  const bg = tone === 'error' ? palette.dangerSoft : tone === 'success' ? palette.accentSoft : palette.surfaceAlt;
  const icon: IconName = tone === 'error' ? 'alert-circle' : tone === 'success' ? 'check-circle' : 'info';
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'summary'}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        gap: space.md,
        backgroundColor: bg,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color,
        padding: space.lg,
      }}
    >
      <Feather name={icon} size={18} color={color} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: space.xs }}>
        <AppText variant="bodyStrong" style={{ color }}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="meta" tone="muted">
            {detail}
          </AppText>
        ) : null}
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={action.onPress}
            style={{ minHeight: 32, justifyContent: 'center' }}
          >
            <AppText variant="metaStrong" tone="accent">
              {action.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  const palette = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.huge, gap: space.md }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.surfaceAlt,
        }}
      >
        <Feather name={icon} size={24} color={palette.textMuted} />
      </View>
      <AppText variant="h2" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="body" tone="muted" style={{ textAlign: 'center', maxWidth: 320 }}>
        {body}
      </AppText>
      {action ? <Button label={action.label} onPress={action.onPress} variant="secondary" icon="arrow-right" /> : null}
    </View>
  );
}

export function StatRow({ items }: { items: { label: string; value: string }[] }) {
  const palette = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      {items.map((item, index) => (
        <View
          key={item.label}
          style={{
            flex: 1,
            gap: space.xxs,
            paddingLeft: index === 0 ? 0 : space.md,
            borderLeftWidth: index === 0 ? 0 : 1,
            borderLeftColor: palette.border,
          }}
        >
          <AppText variant="micro" tone="subtle">
            {item.label}
          </AppText>
          <AppText variant="numberSmall" numberOfLines={1} adjustsFontSizeToFit>
            {item.value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export function Thumb({
  uri,
  size = 56,
  label,
}: {
  uri: string;
  size?: number;
  label?: string;
}) {
  const palette = useTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: palette.surfaceAlt,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {failed || !uri ? (
        <Feather name="image" size={size / 3} color={palette.textSubtle} />
      ) : (
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          accessibilityLabel={label ?? 'Image thumbnail'}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

export function Divider() {
  const palette = useTheme();
  return <View style={{ height: 1, backgroundColor: palette.border, marginVertical: space.lg }} />;
}

export function TabBar({
  active,
  onNavigate,
}: {
  active: 'index' | 'presets' | 'history' | 'pdf';
  onNavigate: (route: 'index' | 'presets' | 'history' | 'pdf') => void;
}) {
  const palette = useTheme();
  const insets = useSafeAreaInsets();
  const items: { route: 'index' | 'presets' | 'history' | 'pdf'; label: string; icon: IconName }[] = [
    { route: 'index', label: 'Fit', icon: 'sliders' },
    { route: 'presets', label: 'Presets', icon: 'bookmark' },
    { route: 'history', label: 'History', icon: 'clock' },
    { route: 'pdf', label: 'PDF', icon: 'file-text' },
  ];

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: palette.surface,
        borderTopWidth: 1,
        borderTopColor: palette.border,
        paddingBottom: Math.max(insets.bottom, space.sm),
        paddingTop: space.sm,
        paddingHorizontal: space.sm,
      }}
    >
      {items.map((item) => {
        const selected = item.route === active;
        return (
          <Pressable
            key={item.route}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            onPress={() => onNavigate(item.route)}
            style={({ pressed }) => [
              {
                flex: 1,
                minHeight: layout.touchTarget,
                alignItems: 'center',
                justifyContent: 'center',
                gap: space.xxs,
                borderRadius: radius.md,
                backgroundColor: pressed ? palette.surfaceAlt : 'transparent',
              },
            ]}
          >
            <Feather
              name={item.icon}
              size={19}
              color={selected ? palette.accent : palette.textMuted}
            />
            <AppText
              variant="metaStrong"
              style={{ fontSize: 11, color: selected ? palette.accent : palette.textMuted }}
            >
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const platformShadow = (scheme: ColorSchemeName) => (scheme === 'dark' ? shadow.raised : shadow.card);

export const isWeb = Platform.OS === 'web';
