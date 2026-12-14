/** Offer inputs: token, quantity and the largest haircut the user accepts. */
import React from 'react'
import { View } from 'react-native'
import { Button, Card, Field, Label, Pill } from '../../components/ui'
import { HAIRCUT_PRESETS, isQuickToken, QUICK_TOKENS } from '../../config/tokens'
import { CLEARED_ASSESSMENT } from '../../state/appState'
import { useAppStore } from '../../state/AppStore'
import { isFrozen } from '../../state/selectors'
import { layout } from '../../theme/theme'

export function OfferForm({ onAssess }: { onAssess: () => void }) {
  const { state, update } = useAppStore()
  const checking = state.loading === 'Checking the real price…'
  const [waiting, setWaiting] = React.useState(false)
  React.useEffect(() => {
    if (!checking) {
      setWaiting(false)
      return
    }
    const timer = setTimeout(() => setWaiting(true), 4500)
    return () => clearTimeout(timer)
  }, [checking])
  const frozen = isFrozen(state)
  const policyFrozen = !!state.orderId || !!state.swap || !!state.loading || !!state.watch
  const showMintField = state.customMint || !isQuickToken(state.mint)

  return (
    <Card>
      <Label>Which token are you being paid in?</Label>
      <View style={layout.wrap}>
        {QUICK_TOKENS.map((token) => (
          <Pill
            key={token.symbol}
            label={token.symbol}
            active={!state.customMint && state.mint === token.mint}
            disabled={frozen}
            onPress={() =>
              update({ customMint: false, mint: token.mint, quantity: token.defaultQuantity, ...CLEARED_ASSESSMENT })
            }
          />
        ))}
        <Pill label="Other…" active={showMintField} disabled={frozen} onPress={() => update({ customMint: true })} />
        <Pill label="Scan QR" active={false} disabled={frozen} onPress={() => update({ scannerOpen: true })} />
      </View>
      {showMintField && (
        <Field
          label="Token address"
          value={state.mint}
          placeholder="Paste the token's address"
          onChangeText={(value) => update({ mint: value.trim(), ...CLEARED_ASSESSMENT })}
          editable={!frozen}
        />
      )}
      <Field
        label="How many tokens?"
        value={state.quantity}
        onChangeText={(quantity) => update({ quantity, ...CLEARED_ASSESSMENT })}
        numeric
        editable={!frozen}
      />
      {state.sender !== '' && <Field label="Payer wallet from offer" value={state.sender}
        editable={!frozen} onChangeText={sender => update({ sender })} />}
      <Label>How much below market price is OK?</Label>
      <View style={layout.wrap}>
        {HAIRCUT_PRESETS.map((preset) => (
          <Pill
            key={preset}
            label={`${preset}%`}
            active={state.maxLoss === preset}
            disabled={policyFrozen}
            onPress={() => update({ maxLoss: preset, quote: null })}
          />
        ))}
      </View>
      <Field
        label="Or type your own (%)"
        value={state.maxLoss}
        onChangeText={(maxLoss) => update({ maxLoss, quote: null })}
        numeric
        editable={!policyFrozen}
      />
      <Button icon="search" title={checking ? (waiting ? 'Still waiting for live prices…' : 'Checking CoinGecko and Jupiter…') : state.quote ? 'Refresh quote' : 'Check real value'} onPress={onAssess} disabled={!!state.loading || !!state.orderId} />
    </Card>
  )
}
