import test from 'node:test'
import assert from 'node:assert/strict'
import { watchedSeconds, progressLabel, nextProgress } from '../src/playback.ts'

const first = { playing: true, timestamp: 1000, position: 101, rate: 1, part: 1, duration: 214 }
const next = { ...first, timestamp: 2000, position: 102 }

test('续播位置不等于实际观看时长，倍速按实际秒数记录', () => {
  assert.equal(watchedSeconds(undefined, first), 0)
  assert.equal(watchedSeconds(first, next), 1)
  assert.equal(watchedSeconds({ ...first, rate: 2 }, { ...next, position: 103 }), 1)
  assert.equal(progressLabel({ ...first, watched: 7 }), '已观看 00:07 · 播至 01:41 / 03:34')
})

test('自然播放至片尾才打勾，重播保留完成状态，下一集单独计进度', () => {
  const end = { ...first, position: 213.6 }
  const skipped = nextProgress(undefined, end, 0)
  assert.equal(skipped.complete, false)
  const complete = nextProgress(undefined, end, 1)
  assert.equal(complete.complete, true)
  assert.equal(nextProgress(complete, first, 0).complete, true)
  assert.equal(nextProgress(complete, { ...first, part: 2 }, 0).complete, false)
})

test('暂停、缓冲、跳播、切集和电脑休眠不增加观看时长', () => {
  assert.equal(watchedSeconds({ ...first, playing: false }, next), 0)
  for (const change of [{ position: 101 }, { position: 160 }, { position: 20 }, { part: 2 }, { timestamp: 90000 }]) {
    assert.equal(watchedSeconds(first, { ...next, ...change }), 0)
  }
})
