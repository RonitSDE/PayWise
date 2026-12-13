/** Activity tab: finalized receipts with explorer links, sharing and the local archive. */
import React from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { Button, Card, ExternalLink, Label, Line, ScreenTitle, Small } from '../../components/ui'
import { explorerTxUrl } from '../../config/env'
import { DEMO } from '../../domain/demo'
import { formatUsd, shorten } from '../../domain/format'
import type { Receipt } from '../../domain/types'
import { useActivityActions } from '../../hooks/useActivityActions'
import { useAppStore } from '../../state/AppStore'
import { isLive } from '../../state/selectors'
import { colors, text } from '../../theme/theme'

function LiveReceipts() {
  const { state } = useAppStore()
  const { shareReceipts, archive } = useActivityActions()
  const busy = !!state.loading
  const { payment, swap, receipt, history } = state
  const rows: { title: string; receipt: Receipt; value: string }[] = [
    ...(payment ? [{ title: 'Incoming payment', receipt: payment, value: `${state.quantity} tokens` }] : []),
    ...(swap ? [{ title: 'USDC conversion', receipt: swap, value: formatUsd(swap.amount) }] : []),
    ...(receipt ? [{ title: 'Reserve transfer', receipt, value: formatUsd(receipt.amount) }] : []),
  ]
  const canArchive = !!payment && !state.reservePending && (!state.orderId || !!swap)

  return (
    <>
      {rows.map((row) => (
        <View key={row.title} style={{ gap: 6 }}>
          <Line label={row.title} value={row.value} tone={colors.accent} />
          <ExternalLink
            label={`${shorten(row.receipt.signature)} ↗ · Finalized`}
            url={explorerTxUrl(row.receipt.signature)}
          />
        </View>
      ))}
      {!payment && <Text style={text.body}>No verified receipts yet.</Text>}
      {receipt && <Line label="Reserve balance at last check" value={formatUsd(state.reserveBalance)} />}
      {payment && <Button secondary title="Share finalized receipt links" onPress={shareReceipts} disabled={busy} />}
      {canArchive && <Button secondary title="Archive & start another payday" onPress={archive} disabled={busy} />}
      {history.length > 0 && (
        <>
          <Label>LOCAL ARCHIVE</Label>
          {[...history].reverse().map((item, i) => (
            <Pressable
              key={item.signature + i}
              accessibilityRole="link"
              onPress={() => Linking.openURL(explorerTxUrl(item.signature))}
            >
              <Line label={item.title} value={`${shorten(item.signature)} ↗`} />
            </Pressable>
          ))}
        </>
      )}
      <Small>Receipts prove balance changes, not fiat redemption or payment of real-world bills.</Small>
    </>
  )
}

function DemoReceipt() {
  const { state, update } = useAppStore()
  const { demoStage } = state
  return (
    <>
      <Line label="Promised market value" value={formatUsd(DEMO.offerUsd)} />
      <Line label="Simulated agreed USDC" value={demoStage >= 2 ? formatUsd(DEMO.agreedUsdc) : '—'} />
      <Line label="New simulated reserve" value={demoStage >= 3 ? formatUsd(DEMO.newReserve) : '—'} />
      <Line label="Simulated remaining" value={demoStage >= 3 ? formatUsd(DEMO.remaining) : '—'} tone={colors.accent} />
      <Small>No signatures, transfers or funds in demo mode.</Small>
      <Button secondary title="Restart demo" onPress={() => update({ demoStage: 0, tab: 'home' })} />
    </>
  )
}

export function ActivityScreen() {
  const { state } = useAppStore()
  const live = isLive(state)
  return (
    <>
      <ScreenTitle kicker="03 / RECEIPTS" title="Proof, not " accent="promises." />
      <Card>
        <Label>{live ? 'FINALIZED CHAIN EVIDENCE' : 'ILLUSTRATIVE PAYDAY RECEIPT'}</Label>
        {live ? <LiveReceipts /> : <DemoReceipt />}
      </Card>
    </>
  )
}
