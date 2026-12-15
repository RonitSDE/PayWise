/** The verdict: market value vs minimum quoted proceeds, the haircut, and what to do next. */
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Bullets, Button, Card, Chip, CoinGeckoAttribution, Label, Line, Small } from '../../components/ui'
import { formatUsd, haircutLabel, shorten } from '../../domain/format'
import type { Quote } from '../../domain/types'
import { useWalletActions } from '../../hooks/useWalletActions'
import { useAppStore } from '../../state/AppStore'
import { acceptanceMatchesQuote, isUsdcOffer } from '../../state/selectors'
import { alpha, colors, layout, text } from '../../theme/theme'

import { PaydayTest } from './PaydayTest'
import { useClock } from '../../hooks/useAppLifecycle'
import { canStartSigning, secondsLeft, exactUsdc } from '../../domain/payday'

interface VerdictActions {
  assess(): void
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
  const now = useClock(500)
  const seconds = secondsLeft(quote, now)
  const readyToSign = canStartSigning(quote, now)
  const busy = !!state.loading
  const { assessment } = quote
  const direct = isUsdcOffer(state)
  const tone = seconds && assessment.allowed ? colors.accent : colors.warning

  return (
    <Card style={{ borderColor: alpha(tone, '66') }}>
      {/* Captured as the shareable image: keep it self-contained. */}
      <View ref={verdictRef} collapsable={false} style={styles.capture}>
        <View style={layout.row}>
          <Label>{`${state.quantity} ${quote.market.symbol}`}</Label>
          <Chip label={!seconds ? 'Expired' : assessment.allowed ? 'Within your limit' : 'Ask for USDC'} color={tone} />
        </View>
        <Small>CoinGecko market value</Small>
        <Text style={[text.value, styles.struck]}>{formatUsd(assessment.marketValue)}</Text>
        <Small>{direct ? 'Direct USDC payment' : 'Jupiter quoted minimum'}</Small>
        <Text style={[text.big, { color: tone }]}>
          {formatUsd(assessment.minimum)} <Text style={{ fontSize: 16, color: colors.muted }}>USDC</Text>
        </Text>
        <View style={[styles.haircut, { borderColor: alpha(tone, '55') }]}>
          <Text style={{ color: tone, fontWeight: '900', fontSize: 18 }}>{haircutLabel(assessment.lossBps).text}</Text>
          <Small style={{ flex: 1 }}>
            {haircutLabel(assessment.lossBps).note} · you said up to {state.maxLoss}% is OK
          </Small>
        </View>
        <Small>
          {`Checked ${new Date(quote.quote.fetchedAt).toLocaleString()} · Powered by CoinGecko API${direct ? '' : ' · Jupiter quote'}`}
        </Small>
      </View>

      {seconds ? <Small>Quote expires in {seconds}s</Small> :
        <Button title="Refresh expired quote" disabled={busy || !!state.orderId} onPress={actions.assess} />}
      <PaydayTest quote={quote} expired={!seconds} refresh={actions.assess} />
      <Button
        secondary
        icon="share-outline"
        title="Share result"
        disabled={busy || !seconds}
        onPress={() => actions.shareVerdict(quote)}
      />

      <Label>Details</Label>
      <Line label="Likely amount" value={formatUsd(assessment.expected)} />
      <Line
        label="Money available to trade"
        value={quote.market.liquidityUsd == null ? 'Unavailable' : `$${quote.market.liquidityUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
      />
      {!direct && <Line label="Sold through" value={quote.quote.router} />}
      <Bullets items={assessment.reasons} />
      <CoinGeckoAttribution />
      <Small>
        Quotes expire after 30 seconds. PayWise checks again before conversion. Network
        fees (paid in SOL) and cash-out fees are not included. 1 USDC is treated as $1.
      </Small>

      <>
          {!assessment.allowed && (
            <Button
              secondary
              icon="swap-horizontal"
              title="Ask to be paid in USDC"
              disabled={busy || !seconds}
              onPress={() => actions.requestUsdc(quote)}
            />
          )}
          {seconds > 0 && assessment.allowed && !readyToSign && !acceptanceMatchesQuote(state) && (
            <Button title="Refresh for more signing time" disabled={busy || !!state.orderId} onPress={actions.assess} />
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
          ) : assessment.allowed && (
            <Button
              icon="create-outline"
              title={state.owner ? 'Sign these terms' : 'Connect to sign terms'}
              disabled={busy || !readyToSign}
              onPress={state.owner ? actions.signTerms : connect}
            />
          )}
          {assessment.allowed && !acceptanceMatchesQuote(state) && <Small>
            {state.quantity} {quote.market.symbol} · mint {state.mint} · minimum {exactUsdc(BigInt(assessment.minimum))} USDC · payer {state.sender.trim() || 'any wallet'}. No money moves.
          </Small>}
          {state.owner !== '' && assessment.allowed && (
            <Button
              secondary
              icon="paper-plane-outline"
              title="Send a payment request"
              disabled={busy || !seconds}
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
