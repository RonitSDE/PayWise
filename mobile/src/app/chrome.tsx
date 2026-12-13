/** App chrome: header, demo banner, notices, busy bar and bottom tab bar. All of it respects the device safe area. */
import React from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandMark, Icon, type IconName, Small } from '../components/ui'
import { shorten } from '../domain/format'
import { isSeekerDevice } from '../services/wallet/seekerConnect'
import type { Tab } from '../state/appState'
import { useAppStore } from '../state/AppStore'
import { isLive, isSeekerProofFresh } from '../state/selectors'
import { alpha, colors, radius, text } from '../theme/theme'

/** Device badge only (Platform.constants.Model === 'Seeker' is spoofable; it never gates a feature). */
const IS_SEEKER_DEVICE = isSeekerDevice()

export function Header({ now }: { now: number }) {
  const { state } = useAppStore()
  const insets = useSafeAreaInsets()
  const live = isLive(state)
  const seekerVerified = isSeekerProofFresh(state, now) && !!state.seekerProof?.verified

  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.brandRow}>
        <BrandMark size={32} />
        <Text style={styles.brand}>PayWise</Text>
      </View>
      <View style={styles.brandRow}>
        {(IS_SEEKER_DEVICE || seekerVerified) && (
          <View style={[styles.pill, { borderColor: alpha(colors.accent, '66') }]}>
            <Text style={[styles.pillText, { color: colors.accent }]}>{seekerVerified ? 'Seeker ✓' : 'Seeker'}</Text>
          </View>
        )}
        {live ? (
          <View style={styles.pill}>
            <View style={styles.dot} />
            <Text style={styles.pillText}>{shorten(state.owner)}</Text>
          </View>
        ) : (
          <View style={[styles.pill, { borderColor: colors.warningBorder, backgroundColor: colors.warningSurface }]}>
            <Text style={[styles.pillText, { color: colors.warning }]}>Demo</Text>
          </View>
        )}
      </View>
    </View>
  )
}

/** Shown on every screen in demo mode, with the way back to the real app. */
export function DemoBanner() {
  const { state, update } = useAppStore()
  if (isLive(state)) return null
  return (
    <View style={styles.banner}>
      <Icon name="flask-outline" size={20} color={colors.warning} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.warning, fontWeight: '700' }}>You're in demo mode</Text>
        <Small>Sample numbers only. No wallet, no real money.</Small>
      </View>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => update({ notice: '', mode: 'live', tab: 'home', demoStage: 0 })}
        style={styles.bannerButton}
      >
        <Text style={{ color: colors.warning, fontWeight: '700' }}>Exit</Text>
      </Pressable>
    </View>
  )
}

export function Notices() {
  const { state, update } = useAppStore()
  if (state.notice === '') return null
  return (
    <View style={[styles.banner, { alignItems: 'flex-start' }]}>
      <Icon name="information-circle-outline" size={20} color={colors.warning} />
      <Text style={[text.body, { flex: 1 }]}>{state.notice}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={10}
        onPress={() => update({ notice: '' })}
      >
        <Icon name="close" size={20} color={colors.muted} />
      </Pressable>
    </View>
  )
}

export function BusyBar() {
  const { state } = useAppStore()
  if (!state.loading) return null
  return (
    <View style={styles.busy} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.accent} />
      <Text style={text.body}>{state.loading}</Text>
    </View>
  )
}

const TABS: { id: Tab; title: string; icon: IconName; activeIcon: IconName }[] = [
  { id: 'home', title: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { id: 'offer', title: 'Check offer', icon: 'search-outline', activeIcon: 'search' },
  { id: 'reserve', title: 'Set aside', icon: 'wallet-outline', activeIcon: 'wallet' },
  { id: 'activity', title: 'History', icon: 'receipt-outline', activeIcon: 'receipt' },
]

export function TabBar() {
  const { state, update } = useAppStore()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const selected = state.tab === tab.id
        const color = selected ? colors.accent : colors.muted
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityLabel={tab.title}
            accessibilityState={{ selected }}
            onPress={() => update({ tab: tab.id })}
            style={styles.navItem}
          >
            <Icon name={selected ? tab.activeIcon : tab.icon} size={23} color={color} />
            <Text style={{ fontSize: 12, fontWeight: selected ? '700' : '500', color }}>{tab.title}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.ink },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  pillText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    padding: 12,
    backgroundColor: colors.warningSurface,
  },
  bannerButton: {
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.raised,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  nav: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingTop: 8,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4, minHeight: 48 },
})
