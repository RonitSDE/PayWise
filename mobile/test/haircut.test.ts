import assert from 'node:assert/strict'
import test from 'node:test'
import { haircutLabel } from '../src/domain/format'

test('haircut label never shows negative zero', () => {
  assert.equal(haircutLabel(0).text, 'No haircut')
  assert.equal(haircutLabel(4).text, 'No haircut')
  assert.equal(haircutLabel(-4).text, 'No haircut')
  assert.equal(haircutLabel(-30).text, '+0.3%')
  assert.equal(haircutLabel(-30).note, 'above the listed price')
  assert.equal(haircutLabel(250).text, '−2.5%')
})
