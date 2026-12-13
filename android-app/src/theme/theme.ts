import { StyleSheet } from 'react-native'

/** Light fintech theme. `accent` is the single accent (a deep Solana green); `onAccent` is text on accent/ink fills. */
export const colors = {
  bg: '#F4F7F6',
  surface: '#FFFFFF',
  raised: '#ECF2EF',
  line: '#E0E8E4',
  ink: '#0B1B16',
  muted: '#5C6E66',
  placeholder: '#74867A',
  border: '#C5D2CC',
  accent: '#0A8F62',
  brandMark: '#14F195',
  onAccent: '#FFFFFF',
  soft: '#E7F5EE',
  warning: '#B26A00',
  warningBorder: '#E6C48C',
  warningSurface: '#FFF8EA',
  error: '#C73A2F',
  scrim: '#0009',
} as const

/** Appends an alpha byte to a 6-digit hex color, e.g. alpha(colors.accent, '55'). */
export const alpha = (hex: string, byte: string) => hex + byte

/** Typography and layout shared by every screen. Component-specific styles live with their component. */
export const text = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 2, color: colors.muted },
  hero: { fontSize: 37, fontWeight: '800', letterSpacing: -1.8, lineHeight: 42, color: colors.ink },
  heading: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  sectionTitle: { fontSize: 21, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14, lineHeight: 20, color: colors.ink },
  small: { fontSize: 12, lineHeight: 17, color: colors.muted },
  muted: { fontSize: 13, color: colors.muted, flexShrink: 1 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: colors.muted },
  big: { fontSize: 36, fontWeight: '800', color: colors.ink, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  value: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  link: { color: colors.accent, fontWeight: '700', fontSize: 12 },
  success: { color: colors.accent },
  warning: { color: colors.warning, fontSize: 13 },
  footer: { fontSize: 10, color: colors.muted, textAlign: 'center', paddingVertical: 10 },
})

export const layout = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 16, paddingBottom: 36 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  square: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
