import {describe, it} from 'node:test'
import assert from 'node:assert/strict'
import EventEmitter from 'node:events'
import {ShutdownRegistry} from '../dist/index.js'

function createReq() {
  return new EventEmitter()
}

describe('ShutdownRegistry', () => {
  describe('register', () => {
    it('returns a handle with isIdle=true', () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      assert.equal(handle.isIdle, true)
    })

    it('returns a handle with isShutdown=false', () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      assert.equal(handle.isShutdown, false)
    })

    it('each register call returns a distinct handle', () => {
      const registry = new ShutdownRegistry()
      const h1 = registry.register()
      const h2 = registry.register()
      assert.notEqual(h1, h2)
    })
  })

  describe('shutdown', () => {
    it('sets isShutdown on a single handle', async () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      await registry.shutdown()
      assert.equal(handle.isShutdown, true)
    })

    it('sets isShutdown on all handles', async () => {
      const registry = new ShutdownRegistry()
      const h1 = registry.register()
      const h2 = registry.register()
      const h3 = registry.register()
      await registry.shutdown()
      assert.equal(h1.isShutdown, true)
      assert.equal(h2.isShutdown, true)
      assert.equal(h3.isShutdown, true)
    })

    it('calls onAbort callbacks on all handles', async () => {
      const registry = new ShutdownRegistry()
      const calls = []
      const h1 = registry.register()
      const h2 = registry.register()
      h1.onAbort(() => calls.push('h1'))
      h2.onAbort(() => calls.push('h2'))
      await registry.shutdown()
      assert.ok(calls.includes('h1'))
      assert.ok(calls.includes('h2'))
    })

    it('works when no handles are registered', async () => {
      const registry = new ShutdownRegistry()
      await registry.shutdown() // must not throw
    })
  })

  describe('request tracking – single handle', () => {
    it('handle becomes not idle when request is tracked', () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      handle.request(createReq())
      assert.equal(handle.isIdle, false)
    })

    it('handle becomes idle again when request closes', () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      const req = createReq()
      handle.request(req)
      req.emit('close')
      assert.equal(handle.isIdle, true)
    })
  })

  describe('request tracking – multiple handles, shared req', () => {
    // Covers onRequestOpen branch: set exists (second handle) vs. set is new (first handle)
    it('both handles track the same request', () => {
      const registry = new ShutdownRegistry()
      const h1 = registry.register()
      const h2 = registry.register()
      const req = createReq()

      h1.request(req) // onRequestOpen: no set yet → creates new Set (else branch)
      h2.request(req) // onRequestOpen: set exists → adds to Set (if branch)

      assert.equal(h1.isIdle, false)
      assert.equal(h2.isIdle, false)
    })

    it('single close event releases both handles (one req, two handles)', () => {
      const registry = new ShutdownRegistry()
      const h1 = registry.register()
      const h2 = registry.register()
      const req = createReq()

      h1.request(req)
      h2.request(req)
      req.emit('close') // onRequestClose: trackers found → releases all, deletes entry

      assert.equal(h1.isIdle, true)
      assert.equal(h2.isIdle, true)
    })

    // Covers onRequestClose branch: trackers undefined (early return)
    it('second close event is a noop (idTrackerMap entry already deleted)', () => {
      const registry = new ShutdownRegistry()
      const handle = registry.register()
      const req = createReq()

      handle.request(req)
      req.emit('close') // first: releases + deletes map entry
      // req.on('close', ...) was used (not once) → listener fires again
      req.emit('close') // second: map entry gone → if (!trackers) return

      // handle remains idle, no error
      assert.equal(handle.isIdle, true)
    })
  })

  describe('request tracking – independent handles, separate reqs', () => {
    it('closing one req does not affect the other handle', () => {
      const registry = new ShutdownRegistry()
      const h1 = registry.register()
      const h2 = registry.register()
      const req1 = createReq()
      const req2 = createReq()

      h1.request(req1)
      h2.request(req2)

      req1.emit('close')

      assert.equal(h1.isIdle, true)
      assert.equal(h2.isIdle, false)
    })
  })
})
