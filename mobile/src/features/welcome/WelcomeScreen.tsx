/** The only screen before a wallet is connected. Nothing else in the app is reachable until then, except the demo. */
import React from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandMark, Button, Icon, type IconName, Small } from '../../components/ui'
import { useWalletActions } from '../../hooks/useWalletActions'
import { journeyStore } from '../../services/storage/journeyStore'
import { SeekerConnectButton } from '../../services/wallet/seekerConnect'
import { useAppStore } from '../../state/AppStore'
import { colors, layout, radius, text } from '../../theme/theme'

const POINTS: { icon: IconName; title: string; detail: string }[] = [
  {
    icon: 'pricetag-outline',
    title: 'See the real value',
    detail: 'What a token payment is worth if you sell it today.',
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Agree on fair terms',
    detail: 'Sign the deal with your wallet before you start.',
  },
  { icon: 'wallet-outline', title: 'Cover your bills', detail: 'Turn pay into USDC and set some aside for bills.' },
]

export function WelcomeScreen() {
  const { state, update } = useAppStore()
  const wallet = useWalletActions()
  const insets = useSafeAreaInsets()
  const busy = !!state.loading
  const SeekerButton = state.seekerReady ? SeekerConnectButton : null

  const markSeen = () => journeyStore.markOnboarded().catch(() => {})

  return (
    <View style={layout.safe}>
      <ScrollView
        contentContainerStyle={[
          layout.content,
          {
            flexGrow: 1,
            justifyContent: 'center',
            gap: 28,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 24,
          },
        ]}
      >
        <View style={{ gap: 16 }}>
          <BrandMark size={56} />
          <Text style={text.hero}>Get paid in crypto without guessing what it's worth.</Text>
          <Text style={[text.body, { color: colors.muted }]}>
            PayWise checks the real selling price of a Solana token payment, so you know what you'll actually take home.
          </Text>
        </View>

        <View style={styles.points}>
          {POINTS.map((point) => (
            <View key={point.title} style={styles.point}>
              <View style={layout.square}>
                <Icon name={point.icon} size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={text.heading}>{point.title}</Text>
                <Small>{point.detail}</Small>
              </View>
            </View>
          ))}
        </View>

        <View style={{ gap: 12 }}>
          {SeekerButton && (
            <SeekerButton
              style={{ height: 56, width: '100%' }}
              enabled={!busy}
              theme="light"
              onPress={() => {
                markSeen()
                wallet.connectSeeker()
              }}
            />
          )}
          <Button
            icon="link-outline"
            secondary={!!SeekerButton}
            title={busy ? 'Connecting…' : SeekerButton ? 'Use another wallet' : 'Connect wallet'}
            disabled={busy}
            onPress={() => {
              markSeen()
              wallet.connect()
            }}
          />
          {state.notice !== '' && <Text style={[text.warning, { textAlign: 'center' }]}>{state.notice}</Text>}
          <Small style={{ textAlign: 'center' }}>
            Works with Phantom, Solflare and other Solana wallets. PayWise never holds your money or keys.
          </Small>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            markSeen()
            update({ mode: 'demo', tab: 'home', notice: '', demoStage: 0 })
          }}
          style={styles.demo}
        >
          <Text style={{ color: colors.ink, fontWeight: '600' }}>No wallet yet? Try a demo</Text>
          <Icon name="arrow-forward" size={16} color={colors.ink} />
        </Pressable>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  points: {
    gap: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
  },
  point: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  demo: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
})
