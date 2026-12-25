import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAccent, contrastTone, sky } from '../src/accent.ts'

test('accept only six-digit hex colors with optional hash', () => {
  assert.equal(parseAccent(' 38BDF8 '), sky)
  assert.equal(parseAccent('#00FF22'), '#00ff22')
  for (const value of ['#abc', 'blue', '#11223344', 'fffzzz', '']) assert.equal(parseAccent(value), null)
})

test('preserve sky blue for charts and adjust low-contrast text separately', () => {
  for (const dark of [false,true]) assert.equal(contrastTone(sky,dark,1.65),sky)
  assert.notEqual(contrastTone(sky,false,5.5),sky)
  assert.notEqual(contrastTone('#ffffff',false,5.5),'#ffffff')
  assert.notEqual(contrastTone('#000000',true,5.5),'#000000')
})
