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
      <Line label="Largest sampled pool share" value={pct(s.topPoolSharePct, `${s.poolsSampled} pools`)} />
      <Line label="Top 10 holder share" value={pct(s.top10HolderPct)} />
      <Line label="Observed hourly high/low range" value={pct(s.hourlyRangePct, `${s.candlesSampled} candles`)} />
      <Line label="Sell share of sampled USD volume" value={pct(s.sellVolumeSharePct, `${s.tradesSampled} trades`)} />
      <Line label="Mint authority" value={s.mintAuthority} />
      <Line label="Freeze authority" value={s.freezeAuthority} />
      <Bullets items={intel.warnings} />
      {intel.missing.length > 0 && (
        <Small>Unavailable: {intel.missing.join(', ')}. Missing evidence is not a safety rating.</Small>
      )}
      <CoinGeckoAttribution />
      <Small>
        Fetched {new Date(intel.fetchedAt).toLocaleTimeString()} · sampled historical observations, not a forecast.
        Authorities may be legitimate issuer controls.
      </Small>
    </>
  )
}

export function IntelligenceCard() {
  const { state } = useAppStore()
  const { intel, mint } = state
  return (
    <Card>
      <Label>COINGECKO · MARKET INTELLIGENCE</Label>
      {intel && intel.mint === mint ? (
        <Signals intel={intel} />
      ) : (
        <Small>Additional market evidence is unavailable. Refresh assessment to retry.</Small>
      )}
      <Line label="Upcoming obligations (before reserve)" value={formatUsd(coverage(state).total)} />
      <Line
        label="Projected shortfall at minimum proceeds"
        value={formatUsd(projectedShortfall(state))}
        tone={colors.warning}
      />
      <Small>Uses last checked reserve if available; excludes fees. Not a guarantee.</Small>
    </Card>
  )
}
