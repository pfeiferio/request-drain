import type {OnAbortFn, RequestConfigs, Task} from "./types.js";
import type {RequestTracker} from "./RequestTracker.js";
import {createRequestConfig} from "./utils.js";
import type {IncomingMessage} from "node:http";

export const SHUTDOWN_KEY = Symbol('shutdown')

/**
 * Represents a middleware-scoped shutdown controller.
 *
 * A handle tracks requests passing through a middleware and
 * allows the middleware to participate in a coordinated shutdown.
 *
 * Each middleware typically registers its own handle via
 * {@link ShutdownRegistry.register}.
 */
export class ShutdownHandle {

  readonly #abortFns: OnAbortFn[] = []
  readonly #requestConfigs: RequestConfigs
  readonly #onRequestClose: (id: symbol) => void
  readonly #onRequestOpen: (id: symbol) => void
  readonly #requestTracker: RequestTracker
  #shutdown: boolean = false

  constructor(
    requestTracker: RequestTracker,
    requestConfigs: RequestConfigs,
    onRequestOpen: (id: symbol) => void,
    onRequestClose: (id: symbol) => void
  ) {
    this.#requestConfigs = requestConfigs
    this.#requestTracker = requestTracker
    this.#onRequestClose = onRequestClose
    this.#onRequestOpen = onRequestOpen
  }

  /**
   * Returns true if no requests are currently tracked by this handle.
   */
  get isIdle() {
    return this.#requestTracker.isEmpty
  }

  /**
   * Returns the number of requests that have been opened but not yet closed.
   */
  get pendingCount() {
    return this.#requestTracker.pendingCount
  }

  /**
   * Waits until all tracked requests have completed or the timeout expires.
   *
   * @param ttl Maximum time to wait in milliseconds.
   * @returns `true` if all requests completed before the timeout, `false` if the timeout expired.
   */
  async waitUntilIdle(ttl: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.isIdle) {
        return resolve(true)
      }

      const onIdle = () => {
        clearTimeout(timeout)
        resolve(true)
      }

      const timeout = setTimeout(() => {
        resolve(false)
        this.#requestTracker.offIdle(onIdle)
      }, ttl).unref()

      this.#requestTracker.onIdle(onIdle)
    })
  }

  /**
   * Indicates whether the shutdown process has started.
   *
   * Middlewares can use this flag to reject new requests.
   */
  get isShutdown() {
    return this.#shutdown
  }

  async [SHUTDOWN_KEY]() {
    this.#shutdown = true
    for (const fn of this.#abortFns) {
      await fn()
    }
  }

  /**
   * Registers a function that will be executed when shutdown begins.
   *
   * Typically used to wait for active requests to finish or to
   * release external resources.
   */
  onAbort(fn: OnAbortFn) {
    this.#abortFns.push(fn)
  }

  startTask(): Task {
    const id = Symbol()
    this.#requestTracker.track(id)
    const task = {
      done: () => {
        this.#requestTracker.release(id)
      }
    }
    return task
  }

  /**
   * Registers a request with this handle.
   *
   * The request is automatically released when its `close` event fires.
   */
  request(req: IncomingMessage) {
    const requestConfig = this.#requestConfigs.get(req) ?? createRequestConfig()
    const id = requestConfig.id
    this.#requestTracker.track(id)
    this.#onRequestOpen(id)

    if (requestConfig.isNew) {
      this.#requestConfigs.set(req, requestConfig)
      requestConfig.isNew = false
      req.on('close', () => this.#onRequestClose(id))
    }
  }
}
