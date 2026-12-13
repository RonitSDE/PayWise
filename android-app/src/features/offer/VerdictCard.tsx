/** The verdict: market value vs minimum quoted proceeds, the haircut, and what to do next. */
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Bullets, Button, Card, Chip, CoinGeckoAttribution, Label, Line, Small } from '../../components/ui'
import { DEMO } from '../../domain/demo'
import { bpsToPercent, formatUsd, shorten } from '../../domain/format'
import type { Quote } from '../../domain/types'
import { useWalletActions } from '../../hooks/useWalletActions'
import { useAppStore } from '../../state/AppStore'
import { acceptanceMatchesQuote, isLive } from '../../state/selectors'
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
  const { state, update } = useAppStore()
  const { connect } = useWalletActions()
  const live = isLive(state)
  const busy = !!state.loading
  const { assessment } = quote
  const tone = assessment.allowed ? colors.accent : colors.warning

  return (
    <Card style={{ borderColor: alpha(tone, '66') }}>
      {/* Captured as the shareable image: keep it self-contained. */}
      <View ref={verdictRef} collapsable={false} style={styles.capture}>
        <View style={layout.row}>
          <Label>{live ? `VERDICT · ${state.quantity} ${quote.market.symbol}` : 'VERDICT · SIMULATED'}</Label>
          <Chip label={assessment.allowed ? 'WITHIN YOUR LIMIT' : 'ASK FOR USDC'} color={tone} />
        </View>
        <Small>Market valuation</Small>
        <Text style={[text.value, styles.struck]}>{formatUsd(assessment.marketValue)}</Text>
        <Small>Minimum quoted proceeds</Small>
        <Text style={[text.big, { color: tone }]}>
          {formatUsd(assessment.minimum)} <Text style={{ fontSize: 16, color: colors.muted }}>USDC</Text>
        </Text>
        <View style={[styles.haircut, { borderColor: alpha(tone, '55') }]}>
          <Text style={{ color: tone, fontWeight: '900', fontSize: 18 }}>−{bpsToPercent(assessment.lossBps)}%</Text>
          <Small style={{ flex: 1 }}>haircut vs market price · your limit {live ? `${state.maxLoss}%` : '10%'}</Small>
        </View>
        <Small>
          {live
            ? `Checked ${new Date(quote.quote.fetchedAt).toLocaleString()} · PAYWISE · CoinGecko market data vs Jupiter quote`
            : 'Simulated example · PAYWISE'}
        </Small>
      </View>

      {live && <Button title="Share this verdict" disabled={busy} onPress={() => actions.shareVerdict(quote)} />}

      <Label>DETAILS</Label>
      <Line label="Expected proceeds" value={formatUsd(assessment.expected)} />
      <Line
        label="Tracked liquidity (USD)"
        value={quote.market.liquidityUsd == null ? 'Unavailable' : `$${quote.market.liquidityUsd.toLocaleString()}`}
      />
      <Line label="Quote route" value={quote.quote.router} />
      <Bullets items={assessment.reasons} />
      {live && <CoinGeckoAttribution />}
      <Small>
        {live
          ? 'Quote by Jupiter (USDC direct where applicable). Planning assumes USDC ≈ USD. Quotes expire; network fees, off-ramp costs and stablecoin risks excluded.'
          : 'Synthetic values only; no CoinGecko or Jupiter request was made.'}
      </Small>

      {live ? (
        <>
          {!assessment.allowed && (
            <Button
              secondary
              title="Request USDC instead"
              disabled={!state.owner || busy}
              onPress={() => actions.requestUsdc(quote)}
            />
          )}
          {acceptanceMatchesQuote(state) ? (
            <>
              <Text style={text.success}>
                ✓ Terms signed by {shorten(state.acceptance!.owner)} · {state.acceptance!.digest.slice(0, 12)}…
              </Text>
              <Button secondary title="Share signed terms" disabled={busy} onPress={actions.shareTerms} />
            </>
          ) : (
            <Button
              title={state.owner ? 'Sign accepted terms with wallet' : 'Connect wallet to sign terms →'}
              disabled={busy}
              onPress={state.owner ? actions.signTerms : connect}
            />
          )}
          <Small>Your wallet signs the token, quantity and minimum USDC you accept. No funds move.</Small>
          {state.owner !== '' && (
            <Button secondary title="Share payment request" disabled={busy} onPress={actions.sharePaymentRequest} />
          )}
        </>
      ) : (
        <Button
          title={`Simulate agreed ${formatUsd(DEMO.agreedUsdc).replace('.00', '')} USDC counteroffer →`}
          onPress={() => update({ demoStage: 2, tab: 'reserve' })}
        />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  capture: { gap: 14, backgroundColor: colors.surface },
  struck: { fontSize: 22, textAlign: 'left', textDecorationLine: 'line-through', color: colors.muted },
  haircut: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12 },
})
