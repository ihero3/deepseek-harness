/** Endpoint validation and error mapping for the Threevideo Host RPC. */

import { transportError } from '@deepseek-ai/dsh-client-connection'

/**
 * Read a required string field from Host RPC input.
 * @param payload - decoded RPC payload.
 * @param field - field name.
 * @returns the string value.
 */
function requiredString(payload: Record<string, unknown>, field: string): string {
  const value = payload[field]
  if (typeof value !== 'string' || value === '') throw new Error(`${field} is required`)
  return value
}

/**
 * Validate the login request at the RPC input boundary.
 * @param payload - decoded RPC payload.
 * @returns the fields the backend accepts.
 */
function readLoginRequest(payload: unknown): {
  email: string
  password: string
  turnstileToken?: string
} {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('email and password are required')
  }
  const fields = payload as Record<string, unknown>
  const turnstileToken = fields.turnstileToken
  return {
    email: requiredString(fields, 'email'),
    password: requiredString(fields, 'password'),
    ...(typeof turnstileToken === 'string' && turnstileToken !== '' ? { turnstileToken } : {}),
  }
}

/**
 * Wrap the Threevideo RPC dispatcher with request validation and visible
 * failures, leaving account state and transport to the caller.
 * @param dispatch - endpoint switch that invokes one operation.
 * @param logError - observability sink for malformed requests and unexpected failures.
 * @returns the dispatcher consumed by the Host connection.
 */
export function createThreevideoRpc(
  dispatch: (endpoint: string, payload: unknown) => Promise<unknown>,
  logError: (endpoint: string, error: unknown) => void,
): (endpoint: string, payload: unknown) => Promise<ReturnType<typeof transportError>> {
  return async (endpoint, payload) => {
    try {
      switch (endpoint) {
        case 'login':
          readLoginRequest(payload)
          break
        case 'getProfile':
        case 'copyInviteLink':
        case 'logout':
        case 'getModels':
        case 'selectModel':
          break
        default:
          throw new Error(`Unknown endpoint: ${endpoint}`)
      }
      return { ok: true, value: await dispatch(endpoint, payload) }
    } catch (error) {
      logError(endpoint, error)
      return transportError(error)
    }
  }
}
