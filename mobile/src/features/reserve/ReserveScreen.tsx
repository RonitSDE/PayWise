/** Reserve tab: convert to USDC, prove the reserve wallet, plan by deadline, transfer and verify. */
import React from 'react'
import { Text } from 'react-native'
import { Stepper } from '../../components/Stepper'
import { Button, Card, Field, Label, Line, ScreenTitle, Small } from '../../components/ui'
import { DEMO, demoBills, demoPlan } from '../../domain/demo'
import { formatUsd } from '../../domain/format'
import type { Plan } from '../../domain/types'
import { useOfferActions } from '../../hooks/useOfferActions'
import { useReserveActions } from '../../hooks/useReserveActions'
import { useAppStore } from '../../state/AppStore'
import { isLive, isReserveProven, isUsdcOffer, journeySteps } from '../../state/selectors'
import { colors, text } from '../../theme/theme'

/** One line per bill: what the plan would hold for it. */
function PlanRows({ plan, nameOf, suffix }: { plan: Plan; nameOf: (id: string) => string; suffix: string }) {
  return (
    <>
      {plan.rows.map((row) => (
        <Line
          key={row.id}
          label={nameOf(row.id)}
          value={`${formatUsd(BigInt(row.existing) + BigInt(row.allocate))} ${suffix}`}
        />
      ))}
    </>
  )
}

function DemoReserveCard() {
  const { state, update } = useAppStore()
  const bills = demoBills()
  const plan = demoPlan(bills)
  return (
    <Card>
      <Label>Agreed pay, in USDC</Label>
      <Text style={text.big}>{formatUsd(DEMO.agreedUsdc)}</Text>
      <Line label="Already set aside" value={formatUsd(DEMO.existingReserve)} />
      <Line label="Set aside now" value={formatUsd(plan.allocation)} tone={colors.accent} />
      <Line label="Left to spend" value={formatUsd(plan.remaining)} />
      <PlanRows plan={plan} nameOf={(id) => bills.find((b) => b.id === id)?.name ?? id} suffix="covered" />
      <Button
        icon="arrow-forward"
        title="Set it aside"
        disabled={state.demoStage < 2}
        onPress={() => update({ demoStage: 3, tab: 'activity' })}
      />
    </Card>
  )
}

function ConversionCard() {
  const { state, update } = useAppStore()
  const reserve = useReserveActions()
  const { assess } = useOfferActions()
  const busy = !!state.loading
  const { payment, swap, quote } = state

  let content: React.ReactNode
  if (!payment) content = <Text style={text.body}>Confirm a payment in Check offer first.</Text>
  else if (isUsdcOffer(state))
    content = <Text style={text.success}>✓ You were paid in USDC, so there's nothing to convert.</Text>
  else if (swap) content = <Text style={text.success}>✓ Converted to {formatUsd(swap.amount)} USDC</Text>
  else if (state.orderId)
    content = (
      <>
        <Text style={text.body}>
          A conversion is already in progress. Wait for it to finish before starting another.
        </Text>
        <Field
          label="Transaction ID (if you have it)"
          value={state.swapSig}
          onChangeText={(swapSig) => update({ swapSig })}
        />
        <Button title="Check if it finished" disabled={busy} onPress={reserve.verifySwap} />
      </>
    )
  else
    content = (
      <>
        <Text style={text.body}>Prices move, so refresh first if it's been a few minutes.</Text>
        <Button secondary icon="refresh" title="Refresh price" disabled={busy} onPress={assess} />
        {quote && <Line label="You'll get at least" value={formatUsd(quote.assessment.minimum)} />}
        <Button
          icon="swap-horizontal"
          title="Convert to USDC"
          disabled={!quote?.assessment.allowed || busy}
          onPress={reserve.executeSwap}
        />
      </>
    )

  return (
    <Card>
      <Text style={text.sectionTitle}>Convert to USDC</Text>
      {content}
    </Card>
  )
}

function ReserveWalletCard() {
  const { state, update } = useAppStore()
  const actions = useReserveActions()
  const busy = !!state.loading
  const { plan, receipt, reservePending, payment } = state
  const proven = isReserveProven(state)
  const proofForThisWallet =
    state.reserveProof?.reserve === state.reserve && (state.reserveProof?.expires ?? 0) > Date.now()

  return (
    <Card>
      <Field
        label="Savings wallet address"
        value={state.reserve}
        onChangeText={(reserve) => update({ reserve, plan: null, reserveBalance: undefined, reserveProof: null })}
        editable={!reservePending && !receipt && !busy}
      />
      <Small>A separate wallet you own, just for bill money. PayWise never locks or holds it.</Small>
      {!receipt && !reservePending && (
        <Button
          secondary
          icon={proofForThisWallet ? 'checkmark-circle' : 'key-outline'}
          title={proofForThisWallet ? 'Savings wallet confirmed' : 'Confirm you own this wallet'}
          disabled={!state.owner || !state.reserve || busy}
          onPress={actions.proveReserve}
        />
      )}
      <Button
        secondary
        icon="calendar-outline"
        title="Plan by due date"
        disabled={!payment || busy || reservePending || !!receipt || (!isUsdcOffer(state) && !state.swap)}
        onPress={actions.refreshPlan}
      />
      {plan && (
        <>
          <Line label="Already set aside" value={formatUsd(state.reserveBalance)} />
          <Line label="Set aside now" value={formatUsd(plan.allocation)} tone={colors.accent} />
          <Line label="Left to spend" value={formatUsd(plan.remaining)} />
          <Line label="Still not covered" value={formatUsd(plan.unfunded)} tone={colors.warning} />
          <PlanRows plan={plan} nameOf={(id) => state.bills.find((b) => b.id === id)?.name ?? id} suffix="planned" />
          <Button
            icon="arrow-down-circle-outline"
            title="Move to savings wallet"
            disabled={busy || reservePending || !!receipt || plan.allocation === '0' || !proven}
            onPress={actions.fundReserve}
          />
        </>
      )}
      {reservePending && (
        <>
          <Text style={text.body}>
            We're not sure the transfer went through yet. Check it with the transaction ID from your wallet before
            trying again.
          </Text>
          <Field
            label="Transaction ID"
            value={state.reserveSig}
            onChangeText={(reserveSig) => update({ reserveSig })}
          />
          <Button title="Check transfer" disabled={!state.reserveSig || busy} onPress={actions.verifyReserveFunding} />
        </>
      )}
      {receipt && <Text style={text.success}>✓ Moved to your savings wallet</Text>}
    </Card>
  )
}

export function ReserveScreen() {
  const { state } = useAppStore()
  const live = isLive(state)
  return (
    <>
      <ScreenTitle
        title="Set aside for bills"
        subtitle="Convert your pay to USDC, then save for bills in due-date order."
      />
      {live && <Stepper steps={journeySteps(state)} />}
      {live ? (
        <>
          <ConversionCard />
          <ReserveWalletCard />
        </>
      ) : (
        <DemoReserveCard />
      )}
    </>
  )
}
