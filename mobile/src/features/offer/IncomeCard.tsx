/** Step 3: verify the incoming payment, found by Payday Radar or pasted by the user. */
import React from 'react'
import { Text } from 'react-native'
import { Button, Card, Field, Small } from '../../components/ui'
import { shorten } from '../../domain/format'
import { usePaydayActions } from '../../hooks/usePaydayActions'
import { useAppStore } from '../../state/AppStore'
import { isLocked } from '../../state/selectors'
import { text } from '../../theme/theme'

export function IncomeCard() {
  const { state, update } = useAppStore()
  const payday = usePaydayActions()
  const busy = !!state.loading
  const locked = isLocked(state)

  return (
    <Card>
      <Text style={text.sectionTitle}>Confirm the payment arrived</Text>
      <Field
        label="Who is paying you? (their wallet address)"
        value={state.sender}
        onChangeText={(sender) => update({ sender })}
        editable={!locked && !busy && !state.watch}
      />
      <Field
        label="Transaction ID (optional)"
        value={state.sig}
        onChangeText={(sig) => update({ sig })}
        editable={!locked && !busy}
      />
      {!state.payment && (
        <>
          <Button
            secondary
            icon={state.watch ? 'stop-circle-outline' : 'notifications-outline'}
            title={state.watch ? 'Stop watching' : 'Watch for this payment'}
            disabled={busy || (!state.watch && (!state.quote || !state.owner || !state.sender))}
            onPress={state.watch ? payday.stopRadar : payday.startRadar}
          />
          {state.radarStatus !== '' && <Small>{state.radarStatus}</Small>}
          {state.radar?.matches.map((match) => (
            <Button
              key={match.signature}
              secondary
              title={`Use payment ${shorten(match.signature)}`}
              disabled={busy}
              onPress={() => update({ sig: match.signature })}
            />
          ))}
          <Small>
            We check the payer's recent transactions while the app is open. You can also paste the transaction ID
            yourself.
          </Small>
        </>
      )}
      {state.payment ? (
        <Text style={text.success}>✓ Payment confirmed · {shorten(state.payment.signature)}</Text>
      ) : (
        <Button
          icon="checkmark-circle-outline"
          title="Confirm payment"
          disabled={!state.quote || !state.owner || busy}
          onPress={payday.verifyPayment}
        />
      )}
    </Card>
  )
}
