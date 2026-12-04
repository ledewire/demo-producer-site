import { NextResponse } from 'next/server'
import { AuthError, ForbiddenError, LedewireError } from '@ledewire/node'

/**
 * Turns an SDK error into the JSON a Route Handler returns: `{ error }` with the API's status,
 * or `401 Not authenticated` when the session token was refused. Anything that isn't an SDK
 * error is rethrown.
 *
 * `ForbiddenError` is checked before `LedewireError`, of which it is a subclass.
 */
export function apiErrorResponse(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 })
  }
  if (err instanceof LedewireError) {
    return NextResponse.json({ error: err.message }, { status: err.statusCode })
  }
  throw err
}
