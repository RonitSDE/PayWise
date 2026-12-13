/** Home: connect card, reserve coverage, wallet, remaining funds, Payday Radar status and bills. */
import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { Button, Card, Chip, CoinGeckoAttribution, Heading, Label, ScreenTitle, Small } from '../../components/ui'
import { formatUsd, shorten } from '../../domain/format'
import { hasWidget } from '../../hooks/useAppLifecycle'
import { useWalletActions } from '../../hooks/useWalletActions'
import { isSeekerDevice, SeekerConnectButton } from '../../services/wallet/seekerConnect'
import { useAppStore } from '../../state/AppStore'
import { coverage, isLive, isLocked, isSeekerProofFresh, remainingPayday } from '../../state/selectors'
import { alpha, colors, layout, text } from '../../theme/theme'

function ConnectCard() {
  const { state, update } = useAppStore()
  const wallet = useWalletActions()
  const SeekerButton = state.seekerReady ? SeekerConnectButton : null
  return (
    <Card style={{ borderColor: alpha(colors.accent, '55') }}>
      <Label>STEP 0 · CONNECT</Label>
      <Text style={text.sectionTitle}>Connect your Solana wallet</Text>
      <Small>
        Uses Mobile Wallet Adapter. PAYWISE never holds keys or funds, and nothing moves without your approval in the
        wallet.
      </Small>
      {SeekerButton && (
        <SeekerButton
          style={{ height: 56, width: '100%' }}
          enabled={!state.loading}
          theme="light"
          onPress={wallet.connectSeeker}
        />
      )}
      <Button
        secondary={!!SeekerButton}
        title={SeekerButton ? 'Use another wallet' : 'Connect wallet →'}
        disabled={!!state.loading}
        onPress={wallet.connect}
      />
      <Button secondary title="Check an offer first" onPress={() => update({ tab: 'offer' })} />
    </Card>
  )
}

function CoverageCard() {
  const { state, update } = useAppStore()
  const { connect } = useWalletActions()
  const live = isLive(state)
  const { covered, total, percent } = coverage(state)
  return (
    <Card style={{ backgroundColor: colors.soft }}>
      <View style={layout.row}>
        <Label>UPCOMING OBLIGATIONS · LAST CHECK</Label>
        <Chip
          label={covered == null ? 'UNVERIFIED' : `${percent}% RESERVED`}
          color={covered == null ? colors.warning : colors.accent}
        />
      </View>
      <Text style={text.big}>
        {covered == null ? '—' : formatUsd(covered)}
        <Text style={{ fontSize: 19, color: colors.muted }}> / {formatUsd(total)}</Text>
      </Text>
      <View style={{ height: 9, backgroundColor: colors.line, borderRadius: 10, overflow: 'hidden' }}>
        <View style={{ backgroundColor: colors.accent, height: 9, borderRadius: 10, width: `${percent}%` }} />
      </View>
      <Small>USDC in a designated reserve, not bills paid. Reserve value can change.</Small>
      <Button
        title={live ? (state.owner ? 'Review my payment →' : 'Connect Solana wallet →') : 'Explore a payday →'}
        onPress={() => (live && !state.owner ? connect() : update({ tab: 'offer' }))}
      />
    </Card>
  )
}

function WalletCard({ now }: { now: number }) {
  const { state } = useAppStore()
  const wallet = useWalletActions()
  const proof = isSeekerProofFresh(state, now) ? state.seekerProof : null
  return (
    <Card>
      <Label>CONNECTED WALLET</Label>
      <Text style={text.sectionTitle}>{shorten(state.owner)}</Text>
      <Button
        secondary
        title="Refresh CoinGecko wallet evidence"
        disabled={!!state.loading}
        onPress={wallet.loadWalletEvidence}
      />
      {state.walletInfo !== '' && (
        <>
          <Small>{state.walletInfo}</Small>
          <CoinGeckoAttribution />
        </>
      )}
      {proof ? (
        <Text style={{ color: proof.verified ? colors.accent : colors.muted, fontWeight: '700' }}>
          {proof.verified
            ? `◆ Verified Seeker owner · Genesis Token #${proof.memberNumber} · checked ${new Date(proof.checkedAt).toLocaleTimeString()}`
            : 'No Seeker Genesis Token found in this wallet.'}
        </Text>
      ) : (
        <Button
          secondary
          title={isSeekerDevice() ? 'Verify my Seeker (Genesis Token)' : 'Verify Seeker ownership'}
          disabled={!!state.loading}
          onPress={wallet.verifySeeker}
        />
      )}
      <Small>Mainnet only · you approve every transaction.</Small>
    </Card>
  )
}

function RemainingCard() {
  const { state, update } = useAppStore()
  const explanation = state.receipt
    ? 'Confirmed incoming proceeds minus finalized reserve transfer.'
    : state.plan
      ? 'Projected after the current reserve plan.'
      : 'Verify and allocate income to see remaining payday funds.'
  return (
    <Card>
      <Label>REMAINING PAYDAY FUNDS</Label>
      <Text style={text.big}>{formatUsd(remainingPayday(state))}</Text>
      <Small>{explanation} Not a wallet balance; fees, taxes and other spending excluded.</Small>
      {hasWidget() && (
        <Button
          secondary
          title={state.widgetEnabled ? 'Hide home-screen widget details' : 'Show obligation coverage on Android widget'}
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
      <Label>PAYDAY RADAR</Label>
      <Text style={text.sectionTitle}>
        {state.watch ? 'Watching for your payday' : 'Never paste a signature if Radar finds it.'}
      </Text>
      <Small>
        {state.watch
          ? state.radarStatus
          : 'Start a watch on a specific assessed offer. Checks while PAYWISE is open and active.'}
      </Small>
      <Button
        secondary
        title={state.watch ? 'Review watch →' : 'Set up payment watch →'}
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
      <Heading>What needs covering</Heading>
      <Card>
        {bills.map((bill, i) => (
          <View
            key={bill.id}
            style={[
              { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 10 },
              i > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
            ]}
          >
            <View style={layout.square}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{bill.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={text.value}>{bill.name}</Text>
              <Small>Due {bill.due}</Small>
            </View>
            <Text style={text.value}>{formatUsd(bill.amount)}</Text>
            {editable && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${bill.name}`}
                onPress={() => update({ bills: state.bills.filter((b) => b.id !== bill.id), plan: null })}
              >
                <Text style={text.muted}>×</Text>
              </Pressable>
            )}
          </View>
        ))}
        {live && (
          <Button
            secondary
            title="＋ Add obligation"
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
  const connected = live && state.owner !== ''
  return (
    <>
      <ScreenTitle
        kicker="THE INCOME-TO-LIFE ENGINE"
        title={'Make every payday\n'}
        accent="count."
        subtitle="Know what you earn. Reserve what you need. Keep control of the rest."
      />
      {live && !state.owner && <ConnectCard />}
      {(!live || connected) && <CoverageCard />}
      {connected && <WalletCard now={now} />}
      {connected && <RemainingCard />}
      {connected && <RadarCard />}
      <BillsCard />
    </>
  )
}
