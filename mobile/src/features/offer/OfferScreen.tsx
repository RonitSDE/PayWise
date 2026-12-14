/** Offer tab: check → verdict → intelligence → (optional) get paid. */
import React, { useRef } from 'react'
import { Text, type View } from 'react-native'
import { Stepper } from '../../components/Stepper'
import { Button, Card, ScreenTitle, Small } from '../../components/ui'
import { useOfferActions } from '../../hooks/useOfferActions'
import { useAppStore } from '../../state/AppStore'
import { journeySteps } from '../../state/selectors'
import { text } from '../../theme/theme'
import { IncomeCard } from './IncomeCard'
import { IntelligenceCard } from './IntelligenceCard'
import { OfferForm } from './OfferForm'
import { VerdictCard } from './VerdictCard'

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
  const quote = state.quote
  const gettingPaid = (state.showJourney || !!state.payment || !!state.watch)

  return (
    <>
      <ScreenTitle
        title="Check an offer"
        subtitle="A token's listed price isn't always what you can sell it for. Check before you say yes."
      />
      <Stepper steps={journeySteps(state)} />
      <OfferForm onAssess={actions.assess} />
      {quote && <VerdictCard quote={quote} verdictRef={verdictRef} actions={actions} />}
      {state.quote && <IntelligenceCard />}
      {state.owner && state.quote && !state.payment && !state.watch && !state.showJourney && <NextStepCard />}
      {state.owner && gettingPaid && (state.quote || state.payment) && <IncomeCard />}
    </>
  )
}
