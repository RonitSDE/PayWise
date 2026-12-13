import { StyleSheet } from 'react-native'

/** Light theme. `accent` is the one brand color (deep green); `onAccent` is text on accent or ink fills. */
export const colors = {
  bg: '#F5F7F6',
  surface: '#FFFFFF',
  raised: '#EEF3F1',
  line: '#E3EAE7',
  ink: '#0E1E19',
  muted: '#5E6F68',
  placeholder: '#8A9A93',
  border: '#CBD7D2',
  accent: '#0A8F62',
  brandMark: '#3CF2A6',
  onAccent: '#FFFFFF',
  soft: '#E8F6EF',
  warning: '#A86200',
  warningBorder: '#EBCB94',
  warningSurface: '#FFF7E8',
  error: '#C73A2F',
  scrim: '#0E1E1999',
} as const

/** Appends an alpha byte to a 6-digit hex color, e.g. alpha(colors.accent, '55'). */
export const alpha = (hex: string, byte: string) => hex + byte

export const radius = { card: 20, control: 14, pill: 999 } as const

/** Typography and layout shared by every screen. Component-specific styles live with their component. */
export const text = StyleSheet.create({
  hero: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 36, color: colors.ink },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, lineHeight: 30, color: colors.ink },
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontSize: 13, lineHeight: 19, color: colors.muted },
  muted: { fontSize: 14, color: colors.muted, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted },
  big: { fontSize: 34, fontWeight: '800', color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  value: { fontSize: 15, fontWeight: '600', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  link: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  success: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  warning: { color: colors.warning, fontSize: 14 },
})

export const layout = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  square: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
