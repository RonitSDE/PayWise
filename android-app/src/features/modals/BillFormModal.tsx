/** Add an upcoming bill (obligation). Form state is local: it only reaches the store once valid. */
import React, { useState } from 'react'
import { Alert, Modal, StyleSheet, Text, View } from 'react-native'
import { Button, Card, Field } from '../../components/ui'
import { isCalendarDate, isoDateFromNow, parseUsdToMicros } from '../../domain/format'
import type { Bill } from '../../domain/types'
import { useAppStore } from '../../state/AppStore'
import { colors, text } from '../../theme/theme'

const MAX_BILLS = 50
const MAX_NAME_LENGTH = 60

function buildBill(name: string, amount: string, due: string, existing: Bill[]): Bill {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > MAX_NAME_LENGTH) throw new Error('Give the bill a name.')
  if (!isCalendarDate(due)) throw new Error('Enter the date as YYYY-MM-DD, for example 2026-12-31.')
  if (existing.length >= MAX_BILLS) throw new Error(`You can add up to ${MAX_BILLS} bills.`)
  return { id: Date.now().toString(), name: trimmed, amount: parseUsdToMicros(amount), due }
}

export function BillFormModal() {
  const { state, update } = useAppStore()
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [due, setDue] = useState(isoDateFromNow(7))
  const close = () => update({ billFormOpen: false })

  const submit = () => {
    try {
      const bill = buildBill(name, amount, due, state.bills)
      update({ bills: [...state.bills, bill], plan: null, billFormOpen: false })
      setName('')
      setAmount('')
    } catch (error) {
      Alert.alert('Check the bill', (error as Error).message)
    }
  }

  return (
    <Modal visible={state.billFormOpen} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.scrim}>
        <Card>
          <Text style={text.sectionTitle}>Add a bill</Text>
          <Field label="Name" value={name} onChangeText={setName} placeholder="Rent, phone, internet…" />
          <Field label="Amount (USD)" value={amount} onChangeText={setAmount} numeric />
          <Field label="Due date (YYYY-MM-DD)" value={due} onChangeText={setDue} />
          <Button title="Add bill" onPress={submit} />
          <Button secondary title="Cancel" onPress={close} />
        </Card>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim, padding: 20 },
})
