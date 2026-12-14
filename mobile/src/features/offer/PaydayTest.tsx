import React, { useState } from 'react'
import { Alert, Share, Text, View } from 'react-native'
import { Button, Field, Line, Pill, Small } from '../../components/ui'
import { formatUsd, parseUsdToMicros } from '../../domain/format'
import { stress, exactUsdc, negotiation, proposal, tokenUnits, requireCurrent } from '../../domain/payday'
import type { Quote } from '../../domain/types'
import { useAppStore } from '../../state/AppStore'
import { coverage } from '../../state/selectors'
import { colors, layout, text } from '../../theme/theme'

export function PaydayTest({ quote, expired, refresh }: { quote: Quote; expired: boolean; refresh(): void }) {
  const { state, update, run } = useAppStore()
  const { total, reserve } = coverage(state)
  const target = state.previewTarget
  const [selection, select] = useState<number | 'range'>(0)
  const range = state.intel?.mint === state.mint ? state.intel.signals.hourlyRangePct : null
  const swing = range != null && range > 0 && range <= 100 ? Math.round(range * 100) : 0
  const drop = selection === 'range' ? swing : selection
  let bills = total
  let invalid = false
  if (!total && target) {
    try { bills = BigInt(parseUsdToMicros(target)) } catch { invalid = true }
  }
  const minimum = BigInt(quote.assessment.minimum)
  const example = minimum * 95n / 100n / 10000n * 10000n
  const result = stress(minimum, bills, total ? reserve ?? 0n : 0n, drop)
  const { buffer, extra } = negotiation(minimum, result.needed, result.proceeds, BigInt(quote.amount))
  const message = proposal(BigInt(quote.assessment.marketValue), result.needed)
  function previewProposal() {
    Alert.alert('Review your USDC request', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Share', onPress: () => run('Preparing request…', async () => {
        requireCurrent(quote)
        await Share.share({ message })
      }) },
    ])
  }
  const short = result.margin < 0n
  const tone = short ? colors.warning : colors.accent
  return (
    <View style={{ padding: 16, borderRadius: 16, gap: 12, backgroundColor: short ? colors.warningSurface : colors.soft }}>
      <Text style={text.heading}>Will this cover my bills?</Text>
      {total ? <Line label="Bills after reserve" value={formatUsd(result.needed)} /> :
        <Field label="Private target in USDC" placeholder="e.g. 100" numeric value={target} onChangeText={previewTarget => update({ previewTarget })} />}
      {!total && !target && example > 0n && example < 1000000000000000000n &&
        <Button secondary title={'Try an example · ' + exactUsdc(example) + ' USDC'}
          onPress={() => update({ previewTarget: exactUsdc(example) })} />}
      {invalid && <Text style={text.warning}>Enter a positive amount with up to six decimals.</Text>}
      {bills > 0n && result.needed > 0n && <Line label="Drop you can absorb" value={buffer === null ? 'Already short' : (Number(buffer) / 100).toFixed(2) + '%'} />}
      <Small>What if the quoted minimum falls before payday?</Small>
      <View style={layout.wrap}>
        {[0, 500, 1000, 2000].map(bps =>
          <Pill key={bps} active={selection === bps || (selection === 'range' && !swing && bps === 0)} label={bps ? '−' + bps / 100 + '%' : 'As quoted'} onPress={() => select(bps)} />)}
        {swing > 0 && <Pill active={selection === 'range'} label={'CoinGecko hourly range · −' + swing / 100 + '%'} onPress={() => select('range')} />}
      </View>
      {selection === 'range' && !swing && <Small>Hourly range unavailable. Showing the original quote.</Small>}
      <Line label="Scenario proceeds"  value={formatUsd(result.proceeds)} />
      {bills > 0n && <>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Remaining target covered" accessibilityValue={{ min: 0, max: 100, now: result.coverage }}
          style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' }}>
          <View style={{ height: 8, width: (result.coverage + '%') as `${number}%`, backgroundColor: tone }} />
        </View>
        <Text accessibilityLiveRegion="polite" style={[text.heading, { color: tone }]}>
          {short ? exactUsdc(-result.margin) + ' USDC short' : result.margin === 0n ? 'Covered exactly' : exactUsdc(result.margin) + ' USDC left'}
        </Text>
        {short && <>
          <Line label="Minimum to cover" value={exactUsdc(result.needed) + ' USDC'} />
          {extra !== null && <Line label="Extra tokens at this rate" value={'≈ ' + tokenUnits(extra, quote.market.decimals) + ' ' + quote.market.symbol} />}
          <Small>Token estimate assumes the same rate for a larger payment. Recheck any revised offer.</Small>
          <Small>The request uses the higher of listed value and your minimum, rounded up to cents. Only the proposed amount and network are shared.</Small>
          <Button title={expired ? 'Refresh to negotiate' : 'Preview USDC counteroffer'}
            disabled={!!state.loading || !!state.orderId} onPress={expired ? refresh : previewProposal} />
        </>}
      </>}
      <Small>{total ? (reserve == null ? 'Reserve unchecked, counted as zero. ' : 'Uses the last checked reserve. ') : ''}
        Illustration only. Excludes fees. Your target stays off the shared card and never changes signed terms.</Small>
    </View>
  )
}
