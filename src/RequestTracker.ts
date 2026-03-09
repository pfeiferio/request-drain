import EventEmitter from "node:events";

/**
 * Tracks active request identifiers and emits an `idle` event
 * when all tracked requests have been released.
 *
 * Used internally by {@link ShutdownHandle} to determine when
 * all requests associated with a handle have completed.
 */
export class RequestTracker {

  readonly #store: Set<symbol> = new Set()
  readonly #event = new EventEmitter()

  /**
   * Registers a callback that is executed once the tracker becomes idle.
   *
   * The callback fires when the last tracked request is released.
   */
  onIdle(onIdle: () => void) {
    this.#event.once('idle', onIdle)
    return this
  }

  /**
   * Removes a previously registered idle listener.
   */
  offIdle(handle: () => void) {
    this.#event.removeListener('idle', handle)
    return this
  }

  /**
   * Releases a previously tracked request identifier.
   *
   * If this call removes the last active request, the tracker
   * emits an `idle` event.
   */
  release(id: symbol): this {
    if (!this.#store.has(id)) return this
    this.#store.delete(id)
    if (this.isEmpty) {
      this.#event.emit('idle')
    }

    return this
  }

  /**
   * Marks a request identifier as active.
   */
  track(id: symbol): this {
    this.#store.add(id)
    return this
  }

  /**
   * Indicates whether no requests are currently tracked.
   */
  get isEmpty() {
    return this.#store.size === 0
  }

  /**
   * Returns the number of requests that have been opened but not yet closed.
   */
  get pendingCount() {
    return this.#store.size
  }
}
