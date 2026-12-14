/** CoinGecko market intelligence plus the projected bill shortfall. Missing data says "Unavailable", never a guess. */
import React from 'react'
import { Bullets, Card, CoinGeckoAttribution, Label, Line, Small } from '../../components/ui'
import { formatUsd } from '../../domain/format'
import type { Intelligence } from '../../domain/types'
import { useAppStore } from '../../state/AppStore'
import { coverage, projectedShortfall } from '../../state/selectors'
import { colors } from '../../theme/theme'

const pct = (value: number | null, sample?: string) =>
  value == null ? 'Unavailable' : `${value.toFixed(1)}%${sample ? ` (${sample})` : ''}`

function Signals({ intel }: { intel: Intelligence }) {
  const s = intel.signals
  return (
    <>
      <Line label="Largest trading pool share" value={pct(s.topPoolSharePct, `${s.poolsSampled} pools`)} />
      <Line label="Owned by top 10 holders" value={pct(s.top10HolderPct)} />
      <Line label="Typical hourly price swing" value={pct(s.hourlyRangePct, `${s.candlesSampled} candles`)} />
      <Line
        label="Share of recent trades that were sells"
        value={pct(s.sellVolumeSharePct, `${s.tradesSampled} trades`)}
      />
      <Line label="Issuer can create more" value={s.mintAuthority} />
      <Line label="Issuer can freeze tokens" value={s.freezeAuthority} />
      <Bullets items={intel.warnings} />
      {intel.missing.length > 0 && (
        <Small>Not available: {intel.missing.join(', ')}. Missing data doesn't mean the token is safe or unsafe.</Small>
      )}
      <CoinGeckoAttribution />
      <Small>
        Checked {new Date(intel.fetchedAt).toLocaleTimeString()}. Based on recent history, not a prediction. Issuer
        controls can be legitimate.
      </Small>
    </>
  )
}

export function IntelligenceCard() {
  const { state } = useAppStore()
  const { intel, mint } = state
  return (
    <Card>
      <Label>About this token</Label>
      {intel && intel.mint === mint ? (
        <Signals intel={intel} />
      ) : (
        <Small>More details aren't available right now. Check the offer again to retry.</Small>
      )}
      {state.bills.length > 0 && <>
      <Line label="Your upcoming bills" value={formatUsd(coverage(state).total)} />
      <Line label="Still short if you take this" value={formatUsd(projectedShortfall(state))} tone={colors.warning} />
      <Small>Uses the last checked reserve or zero if unchecked. Fees excluded.</Small>
      </>}
    </Card>
  )
}
