import {describe, it} from 'node:test'
import assert from 'node:assert/strict'
import EventEmitter from 'node:events'
import {SHUTDOWN_KEY, ShutdownHandle} from '../dist/ShutdownHandle.js'
import {RequestTracker} from '../dist/RequestTracker.js'

// Fully wired factory: close event properly propagates to tracker.release()
function createHandle() {
  const tracker = new RequestTracker()
  const configs = new WeakMap()
  const idTrackerMap = new Map()

  const handle = new ShutdownHandle(
    tracker,
    configs,
    (id) => {
      const s = idTrackerMap.get(id)
      if (s) s.add(tracker)
      else idTrackerMap.set(id, new Set([tracker]))
    },
    (id) => {
      const trackers = idTrackerMap.get(id)
      if (!trackers) return
      trackers.forEach(t => t.release(id))
      idTrackerMap.delete(id)
    }
  )
  return {handle, tracker, configs}
}

function createReq() {
  return new EventEmitter()
}

describe('ShutdownHandle', () => {
  describe('isIdle', () => {
    it('is true when no requests are tracked', () => {
      const {handle} = createHandle()
      assert.equal(handle.isIdle, true)
    })

    it('is false when a request is tracked', () => {
      const {handle} = createHandle()
      handle.request(createReq())
      assert.equal(handle.isIdle, false)
    })

    it('is true again after request closes', () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      req.emit('close')
      assert.equal(handle.isIdle, true)
    })
  })

  describe('pendingCount', () => {
    it('is 0 when no requests are tracked', () => {
      const {handle} = createHandle()
      assert.equal(handle.pendingCount, 0)
    })

    it('increases when a request is tracked', () => {
      const {handle} = createHandle()
      handle.request(createReq())
      assert.equal(handle.pendingCount, 1)
    })

    it('decreases when a request closes', () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      req.emit('close')
      assert.equal(handle.pendingCount, 0)
    })
  })

  describe('isShutdown', () => {
    it('is false initially', () => {
      const {handle} = createHandle()
      assert.equal(handle.isShutdown, false)
    })

    it('is true after SHUTDOWN_KEY is called', async () => {
      const {handle} = createHandle()
      await handle[SHUTDOWN_KEY]()
      assert.equal(handle.isShutdown, true)
    })
  })

  describe('waitUntilIdle', () => {
    it('resolves immediately when already idle', async () => {
      const {handle} = createHandle()
      const result = await handle.waitUntilIdle(5000)
      assert.equal(result, true)
    })

    it('resolves when request closes before ttl (idle fires first)', async () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      const p = handle.waitUntilIdle(5000)
      req.emit('close')
      assert.equal(await p, true)
    })

    it('resolves after ttl when request never closes (timeout fires first)', async () => {
      const {handle} = createHandle()
      handle.request(createReq())

      // waitUntilIdle uses setTimeout(...).unref() which lets the event loop exit early.
      // Patch globalThis.setTimeout so .unref() is a no-op, keeping the timer ref'd.
      const original = globalThis.setTimeout
      globalThis.setTimeout = (fn, delay) => {
        const t = original(fn, delay)
        t.unref = () => t
        return t
      }

      try {
        const start = Date.now()
        const result = await handle.waitUntilIdle(50)
        assert.ok(Date.now() - start >= 40)
        assert.equal(result, false)
      } finally {
        globalThis.setTimeout = original
      }
    })
  })

  describe('request', () => {
    it('registers close listener only on first call (isNew=true path)', () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      assert.equal(req.listenerCount('close'), 1)
    })

    it('does not add another close listener for same req (isNew=false path)', () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      handle.request(req)
      assert.equal(req.listenerCount('close'), 1)
    })

    it('uses existing requestConfig when req was seen before', () => {
      const {handle, configs} = createHandle()
      const req = createReq()
      handle.request(req)
      // config is now stored, isNew=false
      assert.ok(configs.has(req))
      assert.equal(configs.get(req).isNew, false)
      // second request uses existing config → no extra listener
      handle.request(req)
      assert.equal(req.listenerCount('close'), 1)
    })

    it('tracks each request call in the tracker', () => {
      const {handle} = createHandle()
      const req = createReq()
      handle.request(req)
      handle.request(req) // same req, same id → track called twice but Set deduplicates
      assert.equal(handle.isIdle, false)
    })
  })

  describe('startTask', () => {
    it('returns a task with a done() method', () => {
      const {handle} = createHandle()
      const task = handle.startTask()
      assert.equal(typeof task.done, 'function')
    })

    it('makes isIdle false after startTask()', () => {
      const {handle} = createHandle()
      handle.startTask()
      assert.equal(handle.isIdle, false)
    })

    it('makes isIdle true after task.done()', () => {
      const {handle} = createHandle()
      const task = handle.startTask()
      task.done()
      assert.equal(handle.isIdle, true)
    })

    it('tracks multiple tasks independently', () => {
      const {handle} = createHandle()
      const task1 = handle.startTask()
      const task2 = handle.startTask()
      task1.done()
      assert.equal(handle.isIdle, false)
      task2.done()
      assert.equal(handle.isIdle, true)
    })

    it('resolves waitUntilIdle when task is done', async () => {
      const {handle} = createHandle()
      const task = handle.startTask()
      const p = handle.waitUntilIdle(5000)
      task.done()
      await p
    })
  })

  describe('onAbort / SHUTDOWN_KEY', () => {
    it('calls no abortFns when none registered', async () => {
      const {handle} = createHandle()
      await handle[SHUTDOWN_KEY]() // must not throw
    })

    it('calls registered onAbort callback', async () => {
      const {handle} = createHandle()
      let called = false
      handle.onAbort(async () => {
        called = true
      })
      await handle[SHUTDOWN_KEY]()
      assert.equal(called, true)
    })

    it('calls multiple onAbort callbacks in registration order', async () => {
      const {handle} = createHandle()
      const order = []
      handle.onAbort(async () => order.push(1))
      handle.onAbort(async () => order.push(2))
      handle.onAbort(async () => order.push(3))
      await handle[SHUTDOWN_KEY]()
      assert.deepEqual(order, [1, 2, 3])
    })

    it('awaits each onAbort callback before calling the next', async () => {
      const {handle} = createHandle()
      let step = 0
      handle.onAbort(async () => {
        await new Promise(r => setTimeout(r, 10))
        step = 1
      })
      handle.onAbort(async () => {
        assert.equal(step, 1)
      })
      await handle[SHUTDOWN_KEY]()
    })
  })
})
