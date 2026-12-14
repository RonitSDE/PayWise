import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { Field, Line, Pill, Small } from '../../components/ui'
import { formatUsd, parseUsdToMicros } from '../../domain/format'
import { stress, exactUsdc } from '../../domain/payday'
import type { Quote } from '../../domain/types'
import { useAppStore } from '../../state/AppStore'
import { coverage } from '../../state/selectors'
import { colors, layout, text } from '../../theme/theme'

export function PaydayTest({ quote }: { quote: Quote }) {
  const { state, update } = useAppStore()
  const { total, reserve } = coverage(state)
  const target = state.previewTarget
  const [drop, setDrop] = useState(0)
  const range = state.intel?.mint === state.mint ? state.intel.signals.hourlyRangePct : null
  const swing = range != null && range > 0 && range <= 100 ? Math.round(range * 100) : 0
  let bills = total
  let invalid = false
  if (!total && target) {
    try { bills = BigInt(parseUsdToMicros(target)) } catch { invalid = true }
  }
  const result = stress(BigInt(quote.assessment.minimum), bills, total ? reserve ?? 0n : 0n, drop)
  const short = result.margin < 0n
  const tone = short ? colors.warning : colors.accent
  return (
    <View style={{ padding: 16, borderRadius: 16, gap: 12, backgroundColor: short ? colors.warningSurface : colors.soft }}>
      <Text style={text.heading}>Will this cover my bills?</Text>
      {total ? <Line label="Bills after reserve" value={formatUsd(result.needed)} /> :
        <Field label="Private target in USDC" placeholder="e.g. 100" numeric value={target} onChangeText={previewTarget => update({ previewTarget })} />}
      {invalid && <Text style={text.warning}>Enter a positive amount with up to six decimals.</Text>}
      <Small>What if the quoted minimum falls before payday?</Small>
      <View style={layout.wrap}>
        {[0, 500, 1000, 2000].map(bps =>
          <Pill key={bps} active={drop === bps} label={bps ? '−' + bps / 100 + '%' : 'As quoted'} onPress={() => setDrop(bps)} />)}
        {swing > 0 && <Pill active={drop === swing} label={'CoinGecko hourly range · −' + swing / 100 + '%'} onPress={() => setDrop(swing)} />}
      </View>
      <Line label="Scenario proceeds" value={formatUsd(result.proceeds)} />
      {bills > 0n && <>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Remaining target covered" accessibilityValue={{ min: 0, max: 100, now: result.coverage }}
          style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' }}>
          <View style={{ height: 8, width: (result.coverage + '%') as `${number}%`, backgroundColor: tone }} />
        </View>
        <Text accessibilityLiveRegion="polite" style={[text.heading, { color: tone }]}>
          {short ? exactUsdc(-result.margin) + ' USDC short' : result.margin === 0n ? 'Covered exactly' : exactUsdc(result.margin) + ' USDC left'}
        </Text>
      </>}
      <Small>{total ? (reserve == null ? 'Reserve unchecked, counted as zero. ' : 'Uses the last checked reserve. ') : ''}
        Illustration only. Excludes fees. Your target stays off the shared card and never changes signed terms.</Small>
    </View>
  )
}
