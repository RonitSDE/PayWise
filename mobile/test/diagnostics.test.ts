import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeError, diagnostics, logEvent, walletHint } from '../src/services/diagnostics.ts'

test('describeError keeps the raw name, code and message for diagnosis', () => {
  const error = Object.assign(new Error('Wallet closed the session'), { code: 'ERROR_SESSION_CLOSED' })
  const text = describeError(error)
  assert.match(text, /name=Error/)
  assert.match(text, /code=ERROR_SESSION_CLOSED/)
  assert.match(text, /message=Wallet closed the session/)
  assert.match(describeError('plain'), /message=plain/)
})

test('the diagnostics log keeps only the most recent entries and can be cleared', () => {
  diagnostics.clear()
  for (let i = 0; i < 70; i++) logEvent(`step ${i}`)
  assert.equal(diagnostics.entries().length, 60)
  assert.match(diagnostics.text(), /step 69$/)
  diagnostics.clear()
  assert.equal(diagnostics.entries().length, 0)
})

test('walletHint explains a wallet that opened but never connected back', () => {
  const error = Object.assign(new Error('Local association cancelled by user'), {
    code: 'Session not established: Local association cancelled by user',
  })
  assert.match(walletHint(error) ?? '', /never connected back/)
  assert.equal(walletHint(new Error('something else')), undefined)
})
