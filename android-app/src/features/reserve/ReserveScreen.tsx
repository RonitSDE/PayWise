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
      <Label>SIMULATED USDC COUNTEROFFER</Label>
      <Text style={text.big}>{formatUsd(DEMO.agreedUsdc)}</Text>
      <Line label="Existing reserve" value={formatUsd(DEMO.existingReserve)} />
      <Line label="New reserve allocation" value={formatUsd(plan.allocation)} tone={colors.accent} />
      <Line label="Remaining after allocation" value={formatUsd(plan.remaining)} />
      <PlanRows plan={plan} nameOf={(id) => bills.find((b) => b.id === id)?.name ?? id} suffix="reserved" />
      <Button
        title="Simulate reserve settlement →"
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
  if (!payment) content = <Text style={text.body}>Verify a real incoming payment in Offer first.</Text>
  else if (isUsdcOffer(state))
    content = <Text style={text.success}>✓ USDC payment verified. No conversion necessary.</Text>
  else if (swap) content = <Text style={text.success}>✓ Finalized conversion: {formatUsd(swap.amount)}</Text>
  else if (state.orderId)
    content = (
      <>
        <Text style={text.body}>An order is recorded. Do not create another order while it may settle.</Text>
        <Field
          label="Swap signature (optional recovery)"
          value={state.swapSig}
          onChangeText={(swapSig) => update({ swapSig })}
        />
        <Button title="Check swap finality" disabled={busy} onPress={reserve.verifySwap} />
      </>
    )
  else
    content = (
      <>
        <Text style={text.body}>Reassess the verified payment if the quote has expired.</Text>
        <Button secondary title="Refresh quote" disabled={busy} onPress={assess} />
        {quote && <Line label="Minimum proceeds" value={formatUsd(quote.assessment.minimum)} />}
        <Button
          title="Review & sign conversion"
          disabled={!quote?.assessment.allowed || busy}
          onPress={reserve.executeSwap}
        />
      </>
    )

  return (
    <Card>
      <Label>CONVERSION · USER APPROVAL</Label>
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
        label="Your separate reserve wallet address"
        value={state.reserve}
        onChangeText={(reserve) => update({ reserve, plan: null, reserveBalance: undefined, reserveProof: null })}
        editable={!reservePending && !receipt && !busy}
      />
      <Small>Prove control by signing a message with the destination wallet. Funds are not locked by PAYWISE.</Small>
      {!receipt && !reservePending && (
        <Button
          secondary
          title={proofForThisWallet ? 'Reserve wallet proven · refresh proof' : 'Prove reserve wallet ownership'}
          disabled={!state.owner || !state.reserve || busy}
          onPress={actions.proveReserve}
        />
      )}
      <Button
        secondary
        title="Refresh deadline-based plan"
        disabled={!payment || busy || reservePending || !!receipt || (!isUsdcOffer(state) && !state.swap)}
        onPress={actions.refreshPlan}
      />
      {plan && (
        <>
          <Line label="Verified existing reserve" value={formatUsd(state.reserveBalance)} />
          <Line label="New reserve allocation" value={formatUsd(plan.allocation)} tone={colors.accent} />
          <Line label="Remaining after allocation" value={formatUsd(plan.remaining)} />
          <Line label="Still unfunded" value={formatUsd(plan.unfunded)} tone={colors.warning} />
          <PlanRows plan={plan} nameOf={(id) => state.bills.find((b) => b.id === id)?.name ?? id} suffix="projected" />
          <Button
            title="Review & sign reserve transfer"
            disabled={busy || reservePending || !!receipt || plan.allocation === '0' || !proven}
            onPress={actions.fundReserve}
          />
        </>
      )}
      {reservePending && (
        <>
          <Text style={text.body}>
            Transfer pending or outcome unknown. Verify the signature from your wallet; do not resend blindly.
          </Text>
          <Field
            label="Reserve transaction signature"
            value={state.reserveSig}
            onChangeText={(reserveSig) => update({ reserveSig })}
          />
          <Button
            title="Verify reserve finality"
            disabled={!state.reserveSig || busy}
            onPress={actions.verifyReserveFunding}
          />
        </>
      )}
      {receipt && <Text style={text.success}>✓ Reserve transfer finalized</Text>}
    </Card>
  )
}

export function ReserveScreen() {
  const { state } = useAppStore()
  const live = isLive(state)
  return (
    <>
      <ScreenTitle
        kicker="02 / RESERVE"
        title="Cover what "
        accent="matters."
        subtitle="Allocate confirmed funds to upcoming obligations in deadline order."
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
