import {describe, it} from 'node:test'
import assert from 'node:assert/strict'
import {RequestTracker} from '../dist/RequestTracker.js'

describe('RequestTracker', () => {
  it('is empty initially', () => {
    const tracker = new RequestTracker()
    assert.equal(tracker.isEmpty, true)
  })

  it('is not empty after track', () => {
    const tracker = new RequestTracker()
    const id = Symbol()
    tracker.track(id)
    assert.equal(tracker.isEmpty, false)
  })

  it('is empty after release', () => {
    const tracker = new RequestTracker()
    const id = Symbol()
    tracker.track(id)
    tracker.release(id)
    assert.equal(tracker.isEmpty, true)
  })

  it('release on unknown id is noop', () => {
    const tracker = new RequestTracker()
    tracker.release(Symbol())
    assert.equal(tracker.isEmpty, true)
  })

  it('tracks multiple ids independently', () => {
    const tracker = new RequestTracker()
    const id1 = Symbol()
    const id2 = Symbol()
    tracker.track(id1)
    tracker.track(id2)
    tracker.release(id1)
    assert.equal(tracker.isEmpty, false)
    tracker.release(id2)
    assert.equal(tracker.isEmpty, true)
  })

  it('emits idle when last request is released', (_, done) => {
    const tracker = new RequestTracker()
    const id = Symbol()
    tracker.track(id)
    tracker.onIdle(() => done())
    tracker.release(id)
  })

  it('does not emit idle if requests remain', () => {
    const tracker = new RequestTracker()
    const id1 = Symbol()
    const id2 = Symbol()
    let idleCalled = false
    tracker.track(id1)
    tracker.track(id2)
    tracker.onIdle(() => {
      idleCalled = true
    })
    tracker.release(id1)
    assert.equal(idleCalled, false)
  })

  it('offIdle removes listener', () => {
    const tracker = new RequestTracker()
    const id = Symbol()
    let idleCalled = false
    tracker.track(id)
    const handler = () => {
      idleCalled = true
    }
    tracker.onIdle(handler)
    tracker.offIdle(handler)
    tracker.release(id)
    assert.equal(idleCalled, false)
  })

  it('track returns this for chaining', () => {
    const tracker = new RequestTracker()
    assert.equal(tracker.track(Symbol()), tracker)
  })

  it('release returns this for chaining', () => {
    const tracker = new RequestTracker()
    const id = Symbol()
    tracker.track(id)
    assert.equal(tracker.release(id), tracker)
  })

  describe('pendingCount', () => {
    it('is 0 initially', () => {
      const tracker = new RequestTracker()
      assert.equal(tracker.pendingCount, 0)
    })

    it('increases when a request is tracked', () => {
      const tracker = new RequestTracker()
      tracker.track(Symbol())
      assert.equal(tracker.pendingCount, 1)
    })

    it('decreases when a request is released', () => {
      const tracker = new RequestTracker()
      const id = Symbol()
      tracker.track(id)
      tracker.release(id)
      assert.equal(tracker.pendingCount, 0)
    })

    it('reflects multiple tracked requests', () => {
      const tracker = new RequestTracker()
      tracker.track(Symbol())
      tracker.track(Symbol())
      assert.equal(tracker.pendingCount, 2)
    })
  })
})
