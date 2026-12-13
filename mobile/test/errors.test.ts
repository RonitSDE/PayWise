import assert from 'node:assert/strict'
import { test } from 'node:test'
import { friendlyError } from '../src/services/errors.ts'

test('a build with no backend asks the user to update instead of showing a config error', () => {
  assert.match(friendlyError({ code: 'backend-not-configured', message: 'x' }), /update PayWise/)
})

test('a server that answers with HTML or is asleep reads as unavailable, not as a crash', () => {
  assert.match(friendlyError({ code: 'backend-unavailable', message: 'Server unavailable (502)' }), /isn't responding/)
})

test('network failures stay a plain connection message', () => {
  assert.match(friendlyError(new TypeError('Network request failed')), /internet connection/)
})
