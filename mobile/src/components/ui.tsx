/** Small presentational building blocks. No state, no side effects beyond the callbacks they receive. */
import React, { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { alpha, colors, elevation, layout, radius, text } from '../theme/theme'

export function Label({ children }: React.PropsWithChildren) {
  return <Text style={text.label}>{children}</Text>
}

export function Heading({ children }: React.PropsWithChildren) {
  return <Text style={text.heading}>{children}</Text>
}

export function Small({ children, style }: React.PropsWithChildren<{ style?: StyleProp<any> }>) {
  return <Text style={[text.small, style]}>{children}</Text>
}

/** Screen headline with an optional one-line explanation. */
export function ScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ gap: 6, paddingTop: 4 }}>
      <Text style={text.title} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={[text.body, { color: colors.muted }]}>{subtitle}</Text> : null}
    </View>
  )
}

/** Icon name from Ionicons (bundled with Expo). */
export type IconName = React.ComponentProps<typeof Ionicons>['name']

export function Icon({ name, size = 20, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />
}

interface ButtonProps {
  title: string
  onPress: () => void
  secondary?: boolean
  disabled?: boolean
  icon?: IconName
}

export function Button({ title, onPress, secondary = false, disabled = false, icon }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={secondary ? colors.ink : colors.onAccent} />}
      <Text style={[styles.buttonText, secondary && { color: colors.ink }]}>{title}</Text>
    </Pressable>
  )
}

interface FieldProps {
  label: string
  value: string
  onChangeText: (value: string) => void
  placeholder?: string
  numeric?: boolean
  editable?: boolean
}

export function Field({ label, value, onChangeText, placeholder = '', numeric = false, editable = true }: FieldProps) {
  const [focused, setFocused] = useState(false)
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <TextInput
        style={[styles.input, focused && styles.inputFocused, !editable && { opacity: 0.6 }]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        autoCapitalize="none"
        autoCorrect={false}
        editable={editable}
        accessibilityLabel={label}
      />
    </View>
  )
}

/** A label/value row. */
export function Line({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={[layout.row, { paddingVertical: 2 }]}>
      <Text style={text.muted}>{label}</Text>
      <Text style={[text.value, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  )
}

export function Chip({ label, color = colors.accent }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { borderColor: alpha(color, '40'), backgroundColor: alpha(color, '12') }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  )
}

export function Card({ children, style }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>
}

export function Pill({
  label,
  active,
  onPress,
  disabled,
}: {
  label: string
  active: boolean
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive, disabled && { opacity: 0.45 }]}
    >
      <Text style={[styles.pillText, active && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  )
}

export function Bullets({ items, color = colors.warning }: { items: string[]; color?: string }) {
  return (
    <>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color, marginTop: 7 }} />
          <Text style={{ color, fontSize: 13, lineHeight: 19, flex: 1 }}>{item}</Text>
        </View>
      ))}
    </>
  )
}

/** Brand square: the shield-check mark from the app icon. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <View style={[styles.brandMark, { width: size, height: size, borderRadius: size * 0.28 }]}>
      <Ionicons name="shield-checkmark" size={size * 0.58} color={colors.brandMark} />
    </View>
  )
}

/** CoinGecko attribution guide: "Powered by CoinGecko API" linked to coingecko.com/en/api/ wherever its data shows. */
export function CoinGeckoAttribution() {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => Linking.openURL('https://www.coingecko.com/en/api/')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <Text style={text.link}>Powered by CoinGecko API</Text>
      <Ionicons name="open-outline" size={13} color={colors.accent} />
    </Pressable>
  )
}

export function ExternalLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      onPress={() => Linking.openURL(url)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <Text style={text.link}>{label}</Text>
      <Ionicons name="open-outline" size={13} color={colors.accent} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.ink,
    borderRadius: radius.control,
    minHeight: 52,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.38 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  buttonText: { fontSize: 15, fontWeight: '700', color: colors.onAccent, textAlign: 'center' },
  input: {
    minHeight: 48,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    color: colors.ink,
    fontSize: 16,
  },
  inputFocused: { borderColor: colors.accent, backgroundColor: colors.surface },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: 4, paddingHorizontal: 10 },
  chipText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 20,
    gap: 14,
    ...elevation,
  },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 42,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { color: colors.ink, fontWeight: '600', fontSize: 14 },
  brandMark: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
})
