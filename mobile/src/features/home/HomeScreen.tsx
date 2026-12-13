/** Home: bills covered, the connected wallet, money left this payday, payment alerts and the bill list. */
import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { Button, Card, Chip, CoinGeckoAttribution, Heading, Icon, Label, ScreenTitle, Small } from '../../components/ui'
import { formatUsd, shorten } from '../../domain/format'
import { hasWidget } from '../../hooks/useAppLifecycle'
import { useWalletActions } from '../../hooks/useWalletActions'
import { isSeekerDevice } from '../../services/wallet/seekerConnect'
import { useAppStore } from '../../state/AppStore'
import { coverage, isLive, isLocked, isSeekerProofFresh, remainingPayday } from '../../state/selectors'
import { colors, layout, text } from '../../theme/theme'

function CoverageCard() {
  const { state, update } = useAppStore()
  const live = isLive(state)
  const { covered, total, percent } = coverage(state)
  return (
    <Card style={{ backgroundColor: colors.soft, borderColor: colors.soft }}>
      <View style={layout.row}>
        <Label>Set aside for bills</Label>
        <Chip
          label={covered == null ? 'Not checked yet' : `${percent}% covered`}
          color={covered == null ? colors.warning : colors.accent}
        />
      </View>
      <Text style={text.big}>
        {covered == null ? '—' : formatUsd(covered)}
        <Text style={{ fontSize: 18, color: colors.muted }}> of {formatUsd(total)}</Text>
      </Text>
      <View style={{ height: 8, backgroundColor: colors.surface, borderRadius: 8, overflow: 'hidden' }}>
        <View style={{ backgroundColor: colors.accent, height: 8, borderRadius: 8, width: `${percent}%` }} />
      </View>
      <Small>This is USDC you've moved to a savings wallet. It doesn't pay the bills for you.</Small>
      <Button
        title={live ? 'Check a payment offer' : 'Start the demo'}
        icon="arrow-forward"
        onPress={() => update({ tab: 'offer' })}
      />
    </Card>
  )
}

function WalletCard({ now }: { now: number }) {
  const { state, update } = useAppStore()
  const wallet = useWalletActions()
  // Mid-journey the saved transactions belong to this wallet, so it must stay connected until they settle.
  const canDisconnect = !isLocked(state) && !state.watch && !state.loading
  const proof = isSeekerProofFresh(state, now) ? state.seekerProof : null
  return (
    <Card>
      <View style={layout.row}>
        <View style={{ gap: 2 }}>
          <Label>Your wallet</Label>
          <Text style={text.sectionTitle}>{shorten(state.owner)}</Text>
        </View>
        <Icon name="wallet-outline" size={24} color={colors.accent} />
      </View>
      {proof ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon
            name={proof.verified ? 'checkmark-circle' : 'close-circle-outline'}
            size={18}
            color={proof.verified ? colors.accent : colors.muted}
          />
          <Text style={{ color: proof.verified ? colors.accent : colors.muted, fontWeight: '600', flex: 1 }}>
            {proof.verified ? `Seeker owner · Genesis Token #${proof.memberNumber}` : 'No Seeker Genesis Token found'}
          </Text>
        </View>
      ) : (
        <Button
          secondary
          icon="phone-portrait-outline"
          title={isSeekerDevice() ? 'Verify my Seeker phone' : 'I own a Seeker phone'}
          disabled={!!state.loading}
          onPress={wallet.verifySeeker}
        />
      )}
      <Button
        secondary
        icon="refresh"
        title="Refresh wallet details"
        disabled={!!state.loading}
        onPress={wallet.loadWalletEvidence}
      />
      {state.walletInfo !== '' && (
        <>
          <Small>{state.walletInfo}</Small>
          <CoinGeckoAttribution />
        </>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={!canDisconnect}
        onPress={() => update({ owner: '', seekerProof: null, walletInfo: '', notice: '', tab: 'home' })}
        style={{ alignSelf: 'center', paddingVertical: 6, opacity: canDisconnect ? 1 : 0.4 }}
      >
        <Text style={{ color: colors.error, fontWeight: '600' }}>Disconnect wallet</Text>
      </Pressable>
      {!canDisconnect && <Small style={{ textAlign: 'center' }}>Finish the current payday before disconnecting.</Small>}
    </Card>
  )
}

function RemainingCard() {
  const { state, update } = useAppStore()
  const explanation = state.receipt
    ? 'What came in, minus what you set aside.'
    : state.plan
      ? 'An estimate, based on your current plan.'
      : 'Confirm a payment to see what you have left.'
  return (
    <Card>
      <Label>Left to spend this payday</Label>
      <Text style={text.big}>{formatUsd(remainingPayday(state))}</Text>
      <Small>{explanation} Fees and taxes aren't included.</Small>
      {hasWidget() && (
        <Button
          secondary
          title={state.widgetEnabled ? 'Hide from home-screen widget' : 'Show on home-screen widget'}
          onPress={() => update({ widgetEnabled: !state.widgetEnabled })}
        />
      )}
    </Card>
  )
}

function RadarCard() {
  const { state, update } = useAppStore()
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={layout.square}>
          <Icon name={state.watch ? 'radio' : 'notifications-outline'} size={20} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={text.heading}>{state.watch ? 'Watching for your payment' : 'Payment alerts'}</Text>
          <Small>
            {state.watch ? state.radarStatus : "We'll spot the payment when it arrives, while the app is open."}
          </Small>
        </View>
      </View>
      <Button
        secondary
        title={state.watch ? 'See details' : 'Set up an alert'}
        onPress={() => update({ tab: 'offer' })}
      />
    </Card>
  )
}

function BillsCard() {
  const { state, update } = useAppStore()
  const live = isLive(state)
  const { bills } = coverage(state)
  const editable = live && !isLocked(state)
  return (
    <>
      <Heading>Upcoming bills</Heading>
      <Card>
        {bills.length === 0 && <Small>Add rent, subscriptions or anything else you need to pay soon.</Small>}
        {bills.map((bill, i) => (
          <View
            key={bill.id}
            style={[
              { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
              i > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
            ]}
          >
            <View style={layout.square}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{bill.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[text.value, { textAlign: 'left' }]}>{bill.name}</Text>
              <Small>Due {bill.due}</Small>
            </View>
            <Text style={text.value}>{formatUsd(bill.amount)}</Text>
            {editable && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${bill.name}`}
                hitSlop={10}
                onPress={() => update({ bills: state.bills.filter((b) => b.id !== bill.id), plan: null })}
              >
                <Icon name="close" size={18} color={colors.muted} />
              </Pressable>
            )}
          </View>
        ))}
        {live && (
          <Button
            secondary
            icon="add"
            title="Add a bill"
            disabled={isLocked(state) || !!state.loading || !!state.watch}
            onPress={() => update({ billFormOpen: true })}
          />
        )}
      </Card>
    </>
  )
}

export function HomeScreen({ now }: { now: number }) {
  const { state } = useAppStore()
  const live = isLive(state)
  return (
    <>
      <ScreenTitle title="Your payday" subtitle="Know what you'll earn, set aside what you need, keep the rest." />
      <CoverageCard />
      {live && <RemainingCard />}
      {live && <RadarCard />}
      <BillsCard />
      {live && <WalletCard now={now} />}
    </>
  )
}
