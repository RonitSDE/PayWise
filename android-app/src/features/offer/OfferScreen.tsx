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
      <Label>INCOMING OFFER</Label>
      <Text style={text.big}>{formatUsd(DEMO.offerUsd)}</Text>
      <Text style={text.body}>Illustrative long-tail project token</Text>
      <Button
        title={state.demoStage === 0 ? 'Reveal executable value' : 'Continue simulated payday'}
        onPress={() => update({ demoStage: state.demoStage === 0 ? 1 : state.demoStage })}
      />
    </Card>
  )
}

function NextStepCard() {
  const { update } = useAppStore()
  return (
    <Card>
      <Label>NEXT · OPTIONAL</Label>
      <Text style={text.sectionTitle}>Getting paid in this token?</Text>
      <Small>
        PAYWISE can verify the payment onchain, convert it to USDC and move part of it into a reserve wallet for your
        bills. You approve every step in your wallet.
      </Small>
      <Button secondary title="Continue: get paid and reserve →" onPress={() => update({ showJourney: true })} />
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
        kicker="01 / COMPENSATION"
        title="Know your "
        accent="real pay."
        subtitle="A token's price isn't what you can sell it for. Check before you accept."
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
