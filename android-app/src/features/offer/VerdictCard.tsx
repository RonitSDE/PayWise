/** The verdict: market value vs minimum quoted proceeds, the haircut, and what to do next. */
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Bullets, Button, Card, Chip, CoinGeckoAttribution, Label, Line, Small } from '../../components/ui'
import { bpsToPercent, formatUsd, shorten } from '../../domain/format'
import type { Quote } from '../../domain/types'
import { useWalletActions } from '../../hooks/useWalletActions'
import { useAppStore } from '../../state/AppStore'
import { acceptanceMatchesQuote } from '../../state/selectors'
import { alpha, colors, layout, text } from '../../theme/theme'

interface VerdictActions {
  shareVerdict(q: Quote): void
  requestUsdc(q: Quote): void
  signTerms(): void
  shareTerms(): void
  sharePaymentRequest(): void
}

export function VerdictCard({
  quote,
  verdictRef,
  actions,
}: {
  quote: Quote
  verdictRef: React.RefObject<React.ComponentRef<typeof View> | null>
  actions: VerdictActions
}) {
  const { state } = useAppStore()
  const { connect } = useWalletActions()
  const busy = !!state.loading
  const { assessment } = quote
  const tone = assessment.allowed ? colors.accent : colors.warning

  return (
    <Card style={{ borderColor: alpha(tone, '66') }}>
      {/* Captured as the shareable image: keep it self-contained. */}
      <View ref={verdictRef} collapsable={false} style={styles.capture}>
        <View style={layout.row}>
          <Label>{`${state.quantity} ${quote.market.symbol}`}</Label>
          <Chip label={assessment.allowed ? 'Within your limit' : 'Ask for USDC'} color={tone} />
        </View>
        <Small>Listed price says</Small>
        <Text style={[text.value, styles.struck]}>{formatUsd(assessment.marketValue)}</Text>
        <Small>Quoted minimum you'd receive</Small>
        <Text style={[text.big, { color: tone }]}>
          {formatUsd(assessment.minimum)} <Text style={{ fontSize: 16, color: colors.muted }}>USDC</Text>
        </Text>
        <View style={[styles.haircut, { borderColor: alpha(tone, '55') }]}>
          <Text style={{ color: tone, fontWeight: '900', fontSize: 18 }}>−{bpsToPercent(assessment.lossBps)}%</Text>
          <Small style={{ flex: 1 }}>
            below the listed price · you said up to {state.maxLoss}% is OK
          </Small>
        </View>
        <Small>
          {`Checked ${new Date(quote.quote.fetchedAt).toLocaleString()} · prices from CoinGecko, selling price from Jupiter`}
        </Small>
      </View>

      <Button
        secondary
        icon="share-outline"
        title="Share result"
        disabled={busy}
        onPress={() => actions.shareVerdict(quote)}
      />

      <Label>Details</Label>
      <Line label="Likely amount" value={formatUsd(assessment.expected)} />
      <Line
        label="Money available to trade"
        value={quote.market.liquidityUsd == null ? 'Unavailable' : `$${quote.market.liquidityUsd.toLocaleString()}`}
      />
      <Line label="Sold through" value={quote.quote.router} />
      <Bullets items={assessment.reasons} />
      <CoinGeckoAttribution />
      <Small>
        This check uses prices under 30 seconds old, and PAYWISE gets a fresh quote before you convert. Network
        fees (paid in SOL) and cash-out fees are not included. 1 USDC is treated as $1.
      </Small>

      <>
          {!assessment.allowed && (
            <Button
              secondary
              icon="swap-horizontal"
              title="Ask to be paid in USDC"
              disabled={!state.owner || busy}
              onPress={() => actions.requestUsdc(quote)}
            />
          )}
          {acceptanceMatchesQuote(state) ? (
            <>
              <Text style={text.success}>✓ You signed these terms · {shorten(state.acceptance!.owner)}</Text>
              <Button
                secondary
                icon="share-outline"
                title="Share signed terms"
                disabled={busy}
                onPress={actions.shareTerms}
              />
            </>
          ) : (
            <Button
              icon="create-outline"
              title="Sign these terms"
              disabled={busy}
              onPress={state.owner ? actions.signTerms : connect}
            />
          )}
          <Small>Your wallet signs the token, the amount and the lowest USDC value you accept. No money moves.</Small>
          {state.owner !== '' && (
            <Button
              secondary
              icon="paper-plane-outline"
              title="Send a payment request"
              disabled={busy}
              onPress={actions.sharePaymentRequest}
            />
          )}
      </>
    </Card>
  )
}

const styles = StyleSheet.create({
  capture: { gap: 14, backgroundColor: colors.surface },
  struck: { fontSize: 22, textAlign: 'left', textDecorationLine: 'line-through', color: colors.muted },
  haircut: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12 },
})
