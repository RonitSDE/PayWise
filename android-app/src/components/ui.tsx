/** Small presentational building blocks. No state, no side effects beyond the callbacks they receive. */
import React from 'react'
import { Linking, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native'
import { alpha, colors, layout, text } from '../theme/theme'

export function Label({ children }: React.PropsWithChildren) {
  return <Text style={text.label}>{children}</Text>
}

export function Heading({ children }: React.PropsWithChildren) {
  return <Text style={text.heading}>{children}</Text>
}

export function Small({ children, style }: React.PropsWithChildren<{ style?: StyleProp<any> }>) {
  return <Text style={[text.small, style]}>{children}</Text>
}

/** Kicker line, large headline with an accented ending, and an optional subtitle. */
export function ScreenTitle({
  kicker,
  title,
  accent,
  subtitle,
}: {
  kicker: string
  title: string
  accent: string
  subtitle?: string
}) {
  return (
    <>
      <Text style={text.kicker}>{kicker}</Text>
      <Text style={text.hero}>
        {title}
        <Text style={{ color: colors.accent }}>{accent}</Text>
      </Text>
      {subtitle ? <Text style={text.body}>{subtitle}</Text> : null}
    </>
  )
}

interface ButtonProps {
  title: string
  onPress: () => void
  secondary?: boolean
  disabled?: boolean
}

export function Button({ title, onPress, secondary = false, disabled = false }: ButtonProps) {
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
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput
        style={[styles.input, !editable && { opacity: 0.6 }]}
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
    <View style={layout.row}>
      <Text style={text.muted}>{label}</Text>
      <Text style={[text.value, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  )
}

export function Chip({ label, color = colors.accent }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { borderColor: alpha(color, '55') }]}>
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
        <Text key={item} style={{ color, fontSize: 13 }}>
          • {item}
        </Text>
      ))}
    </>
  )
}

/** Brand square with the "P" mark. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <View style={[styles.brandMark, { width: size, height: size, borderRadius: size * 0.29 }]}>
      <Text style={{ fontSize: size * 0.55, fontWeight: '900', color: colors.brandMark }}>P</Text>
    </View>
  )
}

/** CoinGecko attribution guide: "Powered by CoinGecko API" linked to coingecko.com/en/api/ wherever its data shows. */
export function CoinGeckoAttribution() {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://www.coingecko.com/en/api/')}>
      <Text style={text.link}>Powered by CoinGecko API ↗</Text>
    </Pressable>
  )
}

export function ExternalLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url)}>
      <Text style={text.link}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.ink,
    borderRadius: 14,
    minHeight: 51,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.78 },
  buttonText: { fontSize: 14, fontWeight: '800', color: colors.onAccent, textAlign: 'center' },
  input: {
    minHeight: 48,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.bg,
    color: colors.ink,
    fontSize: 14,
  },
  chip: { borderWidth: 1, borderRadius: 30, paddingVertical: 5, paddingHorizontal: 9 },
  chipText: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    padding: 17,
    gap: 14,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 30,
    paddingVertical: 9,
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { color: colors.ink, fontWeight: '800', fontSize: 13 },
  brandMark: { backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
})
