/** App chrome: header with mode switch, notice banners, busy bar and bottom tab bar. */
import React from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { BrandMark, Small } from '../components/ui'
import { shorten } from '../domain/format'
import { isSeekerDevice } from '../services/wallet/seekerConnect'
import type { Tab } from '../state/appState'
import { useAppStore } from '../state/AppStore'
import { isLive, isSeekerProofFresh } from '../state/selectors'
import { alpha, colors, text } from '../theme/theme'

/** Device badge only (Platform.constants.Model === 'Seeker' is spoofable; it never gates a feature). */
const IS_SEEKER_DEVICE = isSeekerDevice()

export function Header({ now }: { now: number }) {
  const { state, update } = useAppStore()
  const live = isLive(state)
  const seekerVerified = isSeekerProofFresh(state, now) && !!state.seekerProof?.verified

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <BrandMark />
        <Text style={styles.brand}>
          paywise<Text style={{ color: colors.accent }}>.</Text>
        </Text>
        {(IS_SEEKER_DEVICE || seekerVerified) && (
          <View style={[styles.pill, { borderColor: alpha(colors.accent, '88') }]}>
            <Text style={[styles.pillText, { color: colors.accent, fontWeight: '800' }]}>
              {seekerVerified ? '◆ SEEKER ✓' : '◆ SEEKER'}
            </Text>
          </View>
        )}
        {live && state.owner !== '' && (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{shorten(state.owner)}</Text>
          </View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (!state.loading) update({ notice: '', mode: live ? 'demo' : 'live', tab: 'home' })
        }}
        style={styles.mode}
      >
        <Text style={{ color: live ? colors.accent : colors.warning, fontSize: 11, fontWeight: '800' }}>
          {live ? '● LIVE · tap for demo' : '◉ DEMO · tap to go live'}
        </Text>
        <Text style={text.muted}>⇄</Text>
      </Pressable>
    </View>
  )
}

export function Notices() {
  const { state, update } = useAppStore()
  return (
    <>
      {!isLive(state) && (
        <View style={styles.notice}>
          <Text style={{ color: colors.warning, fontWeight: '800', fontSize: 11 }}>
            INTERACTIVE DEMO · NO REAL FUNDS
          </Text>
          <Small>Explore a simulated payday. Switch to Live for real wallet and market data.</Small>
        </View>
      )}
      {state.notice !== '' && (
        <View style={[styles.notice, { borderColor: alpha(colors.warning, '77') }]}>
          <Text style={{ color: colors.warning, fontWeight: '700' }}>Notice</Text>
          <Text style={text.body}>{state.notice}</Text>
          <Pressable accessibilityRole="button" onPress={() => update({ notice: '' })}>
            <Small>Dismiss</Small>
          </Pressable>
        </View>
      )}
    </>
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

const TABS: { id: Tab; title: string; glyph: string }[] = [
  { id: 'home', title: 'Home', glyph: '⌂' },
  { id: 'offer', title: 'Offer', glyph: '◇' },
  { id: 'reserve', title: 'Reserve', glyph: '▣' },
  { id: 'activity', title: 'Activity', glyph: '≡' },
]

export function TabBar() {
  const { state, update } = useAppStore()
  return (
    <View style={styles.nav} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const selected = state.tab === tab.id
        const color = selected ? colors.accent : colors.muted
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => update({ tab: tab.id })}
            style={styles.navItem}
          >
            <Text style={{ fontSize: 22, color }}>{tab.glyph}</Text>
            <Text style={{ fontSize: 11, fontWeight: '700', color }}>{tab.title}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brand: { fontSize: 25, fontWeight: '900', letterSpacing: -1.4, color: colors.ink },
  pill: { borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 8 },
  pillText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  notice: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    padding: 12,
    gap: 5,
    backgroundColor: colors.warningSurface,
  },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.raised, padding: 12 },
  nav: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingVertical: 9,
    paddingBottom: 13,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
})
