import type {RequestConfig} from "./types.js";

/**
 * Creates a new request configuration used to track a request
 * across multiple middleware handles.
 */
export const createRequestConfig = (): RequestConfig => {
  return {
    isNew: true,
    id: Symbol()
  }
}
