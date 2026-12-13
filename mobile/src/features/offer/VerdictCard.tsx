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
          <Label>{live ? `${state.quantity} ${quote.market.symbol}` : 'Demo result'}</Label>
          <Chip label={assessment.allowed ? 'Fair deal' : 'Ask for USDC'} color={tone} />
        </View>
        <Small>Listed price says</Small>
        <Text style={[text.value, styles.struck]}>{formatUsd(assessment.marketValue)}</Text>
        <Small>You'd actually get at least</Small>
        <Text style={[text.big, { color: tone }]}>
          {formatUsd(assessment.minimum)} <Text style={{ fontSize: 16, color: colors.muted }}>USDC</Text>
        </Text>
        <View style={[styles.haircut, { borderColor: alpha(tone, '55') }]}>
          <Text style={{ color: tone, fontWeight: '900', fontSize: 18 }}>−{bpsToPercent(assessment.lossBps)}%</Text>
          <Small style={{ flex: 1 }}>
            below the listed price · you said up to {live ? `${state.maxLoss}%` : '10%'} is OK
          </Small>
        </View>
        <Small>
          {live
            ? `Checked ${new Date(quote.quote.fetchedAt).toLocaleString()} · prices from CoinGecko, selling price from Jupiter`
            : 'Sample numbers · PayWise demo'}
        </Small>
      </View>

      {live && (
        <Button
          secondary
          icon="share-outline"
          title="Share result"
          disabled={busy}
          onPress={() => actions.shareVerdict(quote)}
        />
      )}

      <Label>Details</Label>
      <Line label="Likely amount" value={formatUsd(assessment.expected)} />
      <Line
        label="Money available to trade"
        value={quote.market.liquidityUsd == null ? 'Unavailable' : `$${quote.market.liquidityUsd.toLocaleString()}`}
      />
      <Line label="Sold through" value={quote.quote.router} />
      <Bullets items={assessment.reasons} />
      {live && <CoinGeckoAttribution />}
      <Small>
        {live
          ? 'Prices change quickly, so this check is only good for a few minutes. Network and cash-out fees are not included. 1 USDC is treated as $1.'
          : 'Made-up numbers. Nothing was looked up.'}
      </Small>

      {live ? (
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
      ) : (
        <Button
          icon="arrow-forward"
          title={`Agree on ${formatUsd(DEMO.agreedUsdc).replace('.00', '')} in USDC instead`}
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
