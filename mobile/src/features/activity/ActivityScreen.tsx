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
    ...(payment ? [{ title: 'Payment received', receipt: payment, value: `${state.quantity} tokens` }] : []),
    ...(swap ? [{ title: 'Converted to USDC', receipt: swap, value: formatUsd(swap.amount) }] : []),
    ...(receipt ? [{ title: 'Moved to savings', receipt, value: formatUsd(receipt.amount) }] : []),
  ]
  const canArchive = !!payment && !state.reservePending && (!state.orderId || !!swap)

  return (
    <>
      {rows.map((row) => (
        <View key={row.title} style={{ gap: 6 }}>
          <Line label={row.title} value={row.value} tone={colors.accent} />
          <ExternalLink
            label={`View on Solscan · ${shorten(row.receipt.signature)}`}
            url={explorerTxUrl(row.receipt.signature)}
          />
        </View>
      ))}
      {!payment && <Text style={text.body}>Nothing here yet. Confirmed payments will show up here.</Text>}
      {receipt && <Line label="Savings wallet balance" value={formatUsd(state.reserveBalance)} />}
      {payment && (
        <Button secondary icon="share-outline" title="Share receipts" onPress={shareReceipts} disabled={busy} />
      )}
      {canArchive && (
        <Button secondary icon="add-circle-outline" title="Start a new payday" onPress={archive} disabled={busy} />
      )}
      {history.length > 0 && (
        <>
          <Label>Earlier paydays</Label>
          {[...history].reverse().map((item, i) => (
            <Pressable
              key={item.signature + i}
              accessibilityRole="link"
              onPress={() => Linking.openURL(explorerTxUrl(item.signature))}
            >
              <Line label={item.title} value={shorten(item.signature)} />
            </Pressable>
          ))}
        </>
      )}
      <Small>Receipts show money moving on Solana. They don't show bills being paid or cash withdrawn.</Small>
    </>
  )
}

function DemoReceipt() {
  const { state, update } = useAppStore()
  const { demoStage } = state
  return (
    <>
      <Line label="Offered (listed price)" value={formatUsd(DEMO.offerUsd)} />
      <Line label="Agreed in USDC" value={demoStage >= 2 ? formatUsd(DEMO.agreedUsdc) : '—'} />
      <Line label="Set aside" value={demoStage >= 3 ? formatUsd(DEMO.newReserve) : '—'} />
      <Line label="Left to spend" value={demoStage >= 3 ? formatUsd(DEMO.remaining) : '—'} tone={colors.accent} />
      <Small>Demo only. Nothing was signed or sent.</Small>
      <Button secondary icon="refresh" title="Restart demo" onPress={() => update({ demoStage: 0, tab: 'home' })} />
    </>
  )
}

export function ActivityScreen() {
  const { state } = useAppStore()
  const live = isLive(state)
  return (
    <>
      <ScreenTitle title="History" subtitle="Every confirmed step, with a link to check it on Solana." />
      <Card>
        <Label>{live ? 'This payday' : 'Demo payday'}</Label>
        {live ? <LiveReceipts /> : <DemoReceipt />}
      </Card>
    </>
  )
}
