/** First-run screen. The primary path needs no wallet: check an offer straight away. */
import React from 'react'
import { Pressable, SafeAreaView, ScrollView, StatusBar, Text, View } from 'react-native'
import { BrandMark, Button, Small } from '../../components/ui'
import { useWalletActions } from '../../hooks/useWalletActions'
import { journeyStore } from '../../services/storage/journeyStore'
import type { Mode, Tab } from '../../state/appState'
import { useAppStore } from '../../state/AppStore'
import { colors, layout, text } from '../../theme/theme'

const STEPS = [
  ['1', 'Check an offer', 'See the real haircut before you accept'],
  ['2', 'Sign the terms', 'Your wallet signs what you agreed to'],
  ['3', 'Get paid & reserve', 'Verify the transfer, convert, cover your bills'],
] as const

export function WelcomeScreen() {
  const { update } = useAppStore()
  const { connect } = useWalletActions()

  const finish = (mode: Mode, tab?: Tab) => {
    journeyStore.markOnboarded().catch(() => {})
    update({ onboarded: true, mode, tab: tab ?? (mode === 'live' ? 'home' : 'offer') })
  }

  return (
    <SafeAreaView style={layout.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={[layout.content, { flexGrow: 1, justifyContent: 'center', gap: 22 }]}>
        <BrandMark size={56} />
        <Text style={text.hero}>
          Paid in tokens?{'\n'}
          <Text style={{ color: colors.accent }}>Know what it's really worth.</Text>
        </Text>
        <Text style={text.body}>
          A token's price isn't what you can sell it for. PAYWISE checks CoinGecko market data against a real Jupiter
          quote before you accept.
        </Text>
        <Small>For freelancers, contributors and grant recipients paid in Solana tokens.</Small>
        <View style={{ gap: 10 }}>
          {STEPS.map(([n, title, detail]) => (
            <View key={n} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={layout.square}>
                <Text style={{ color: colors.accent, fontWeight: '900' }}>{n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[text.value, { textAlign: 'left' }]}>{title}</Text>
                <Small>{detail}</Small>
              </View>
            </View>
          ))}
        </View>
        <Button title="Check an offer · no wallet needed →" onPress={() => finish('live', 'offer')} />
        <Button
          secondary
          title="Connect my wallet"
          onPress={() => {
            finish('live')
            connect()
          }}
        />
        <Pressable accessibilityRole="button" onPress={() => finish('demo')}>
          <Small style={{ textAlign: 'center', fontWeight: '700', color: colors.ink }}>
            Or explore a demo with no real funds
          </Small>
        </Pressable>
        <Small style={{ textAlign: 'center' }}>
          Works with any Mobile Wallet Adapter wallet · mainnet · nothing moves without your approval
        </Small>
      </ScrollView>
    </SafeAreaView>
  )
}
