/** Step 3: verify the incoming payment, found by Payday Radar or pasted by the user. */
import React from 'react'
import { Text } from 'react-native'
import { Button, Card, Field, Label, Small } from '../../components/ui'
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
      <Label>STEP 3 · VERIFY INCOME (SOLANA FINALIZED)</Label>
      <Field
        label="Expected payer wallet"
        value={state.sender}
        onChangeText={(sender) => update({ sender })}
        editable={!locked && !busy && !state.watch}
      />
      <Field
        label="Payment transaction signature"
        value={state.sig}
        onChangeText={(sig) => update({ sig })}
        editable={!locked && !busy}
      />
      {!state.payment && (
        <>
          <Button
            secondary
            title={state.watch ? 'Stop Payday Radar' : 'Start Payday Radar'}
            disabled={busy || (!state.watch && (!state.quote || !state.owner || !state.sender))}
            onPress={state.watch ? payday.stopRadar : payday.startRadar}
          />
          {state.radarStatus !== '' && <Small>{state.radarStatus}</Small>}
          {state.radar?.matches.map((match) => (
            <Button
              key={match.signature}
              secondary
              title={`Use detected transfer ${shorten(match.signature)}`}
              disabled={busy}
              onPress={() => update({ sig: match.signature })}
            />
          ))}
          <Small>
            Foreground watch · latest 12 finalized payer transactions · detects exact direct transfers only. Manual
            signature remains available.
          </Small>
        </>
      )}
      {state.payment ? (
        <Text style={text.success}>✓ Verified net incoming amount · {shorten(state.payment.signature)}</Text>
      ) : (
        <Button
          title="Verify incoming payment"
          disabled={!state.quote || !state.owner || busy}
          onPress={payday.verifyPayment}
        />
      )}
    </Card>
  )
}
