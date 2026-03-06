import type {RequestConfigs} from "./types.js";
import {SHUTDOWN_KEY, ShutdownHandle} from "./ShutdownHandle.js";
import {RequestTracker} from "./RequestTracker.js";

/**
 * Coordinates shutdown across multiple middleware handles.
 *
 * The registry ensures that requests passing through multiple
 * middlewares are tracked correctly and released across all
 * associated trackers when the request closes.
 */
export class ShutdownRegistry {

  #requestConfigs: RequestConfigs = new WeakMap()

  #handles: ShutdownHandle[] = []

  #idRequestTrackerMap: Map<symbol, Set<RequestTracker>> = new Map()

  /**
   * Initiates shutdown by invoking all registered abort handlers.
   *
   * Each handle receives the shutdown signal and executes its
   * registered `onAbort` callbacks.
   */
  async shutdown() {
    const promises = []
    for (const handle of this.#handles) {
      promises.push(handle[SHUTDOWN_KEY]())
    }
    await Promise.allSettled(promises)
  }

  /**
   * Registers a new shutdown handle.
   *
   * Each middleware should create its own handle to track
   * requests and define shutdown behavior.
   */
  register(): ShutdownHandle {
    const requestTracker = new RequestTracker()

    const handle = new ShutdownHandle(
      requestTracker,
      this.#requestConfigs,
      (id) => {
        const set = this.#idRequestTrackerMap.get(id)
        if (set) {
          set.add(requestTracker)
        } else {
          this.#idRequestTrackerMap.set(id, new Set([requestTracker]))
        }
      },
      (id) => {
        const trackers = this.#idRequestTrackerMap.get(id)
        if (!trackers) return
        trackers.forEach(requestTracker => requestTracker.release(id))
        this.#idRequestTrackerMap.delete(id)
      }
    )

    this.#handles.push(handle)
    return handle
  }
}
