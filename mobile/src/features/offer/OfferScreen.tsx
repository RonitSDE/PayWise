/** Offer tab: check → verdict → intelligence → (optional) get paid. */
import React, { useRef } from 'react'
import { Text, type View } from 'react-native'
import { Stepper } from '../../components/Stepper'
import { Button, Card, Label, ScreenTitle, Small } from '../../components/ui'
import { DEMO, demoQuote } from '../../domain/demo'
import { formatUsd } from '../../domain/format'
import { useOfferActions } from '../../hooks/useOfferActions'
import { useAppStore } from '../../state/AppStore'
import { isLive, journeySteps } from '../../state/selectors'
import { text } from '../../theme/theme'
import { IncomeCard } from './IncomeCard'
import { IntelligenceCard } from './IntelligenceCard'
import { OfferForm } from './OfferForm'
import { VerdictCard } from './VerdictCard'

function DemoOfferCard() {
  const { state, update } = useAppStore()
  return (
    <Card>
      <Label>Someone offers to pay you</Label>
      <Text style={text.big}>{formatUsd(DEMO.offerUsd)}</Text>
      <Small>in a small, made-up project token</Small>
      <Button
        icon={state.demoStage === 0 ? 'search' : 'arrow-forward'}
        title={state.demoStage === 0 ? "See what it's really worth" : 'Continue'}
        onPress={() => update({ demoStage: state.demoStage === 0 ? 1 : state.demoStage })}
      />
    </Card>
  )
}

function NextStepCard() {
  const { update } = useAppStore()
  return (
    <Card>
      <Text style={text.sectionTitle}>Taking this payment?</Text>
      <Small>
        PayWise can confirm when it arrives, turn it into USDC and set some aside for your bills. You approve each step
        in your wallet.
      </Small>
      <Button secondary icon="arrow-forward" title="Continue" onPress={() => update({ showJourney: true })} />
    </Card>
  )
}

export function OfferScreen() {
  const { state } = useAppStore()
  const verdictRef = useRef<React.ComponentRef<typeof View>>(null)
  const actions = useOfferActions(verdictRef)
  const live = isLive(state)
  const quote = live ? state.quote : state.demoStage >= 1 ? demoQuote : null
  const gettingPaid = live && (state.showJourney || !!state.payment || !!state.watch)

  return (
    <>
      <ScreenTitle
        title="Check an offer"
        subtitle="A token's listed price isn't always what you can sell it for. Check before you say yes."
      />
      {live && <Stepper steps={journeySteps(state)} />}
      {live ? <OfferForm onAssess={actions.assess} /> : <DemoOfferCard />}
      {quote && <VerdictCard quote={quote} verdictRef={verdictRef} actions={actions} />}
      {live && state.quote && <IntelligenceCard />}
      {live && state.quote && !state.payment && !state.watch && !state.showJourney && <NextStepCard />}
      {gettingPaid && (state.quote || state.payment) && <IncomeCard />}
    </>
  )
}
