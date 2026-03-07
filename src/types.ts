import type {IncomingMessage} from "node:http";

export type RequestConfigs = WeakMap<IncomingMessage, RequestConfig>

export type RequestConfig = {
  isNew: boolean
  id: symbol
}

/**
 * Function executed when shutdown begins.
 * May perform asynchronous cleanup.
 */
export type OnAbortFn = () => void | Promise<void>

export interface Task {
  done(): void
}
