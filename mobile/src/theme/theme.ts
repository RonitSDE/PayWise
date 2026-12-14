import { StyleSheet } from 'react-native'

/** Light theme. `accent` is the one brand color (deep green); `onAccent` is text on accent or ink fills. */
export const colors = {
  bg: '#F3F6F5',
  surface: '#FFFFFF',
  raised: '#EEF3F1',
  line: '#E2E9E6',
  ink: '#0C1C17',
  muted: '#5B6C65',
  placeholder: '#8A9A93',
  border: '#CBD7D2',
  accent: '#0A8F62',
  brandMark: '#3CF2A6',
  onAccent: '#FFFFFF',
  soft: '#E6F5EE',
  accentDeep: '#06704C',
  warning: '#A86200',
  warningBorder: '#EBCB94',
  warningSurface: '#FFF7E8',
  error: '#C73A2F',
  scrim: '#0E1E1999',
} as const

/** Appends an alpha byte to a 6-digit hex color, e.g. alpha(colors.accent, '55'). */
export const alpha = (hex: string, byte: string) => hex + byte

export const radius = { card: 22, control: 16, input: 14, pill: 999 } as const

/** One soft, low elevation for raised surfaces (cards, tab bar). Subtle on purpose: the app is a ledger, not a toy. */
export const elevation = {
  shadowColor: '#0C1C17',
  shadowOpacity: 0.06,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const

/** Typography and layout shared by every screen. Component-specific styles live with their component. */
export const text = StyleSheet.create({
  hero: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 36, color: colors.ink },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, lineHeight: 32, color: colors.ink },
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontSize: 13, lineHeight: 19, color: colors.muted },
  muted: { fontSize: 14, color: colors.muted, flexShrink: 1 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  big: { fontSize: 36, fontWeight: '800', color: colors.ink, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  value: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
    flexShrink: 1,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  link: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  success: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  warning: { color: colors.warning, fontSize: 14 },
})

export const layout = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  square: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
