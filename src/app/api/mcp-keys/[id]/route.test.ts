import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError, ForbiddenError, NotFoundError } from '@ledewire/node'

vi.mock('@/lib/ledewire', () => import('@/__mocks__/ledewire-client'))
vi.mock('@/lib/session', () => ({
  getSession: vi.fn().mockResolvedValue({ accessToken: 'tok', storeId: 'store-abc' }),
}))

import { mockUserMcpKeys } from '@/__mocks__/ledewire-client'
import { getSession } from '@/lib/session'
import { DELETE } from './route'

function revoke(id: string) {
  return DELETE(new NextRequest(`http://localhost/api/mcp-keys/${id}`, { method: 'DELETE' }), {
    params: Promise.resolve({ id }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({ accessToken: 'tok', storeId: 'store-abc' } as any)
})

describe('DELETE /api/mcp-keys/[id]', () => {
  it('revokes the key', async () => {
    mockUserMcpKeys.revoke.mockResolvedValueOnce(undefined)

    const res = await revoke('mcp-key-1')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(mockUserMcpKeys.revoke).toHaveBeenCalledWith('mcp-key-1')
  })

  it("returns 404 as a message for a key that isn't the user's", async () => {
    mockUserMcpKeys.revoke.mockRejectedValueOnce(new NotFoundError('Not found'))

    const res = await revoke('someone-elses-key')

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
  })

  it('returns 401 when the API rejects the session token', async () => {
    mockUserMcpKeys.revoke.mockRejectedValueOnce(new AuthError('expired'))

    const res = await revoke('mcp-key-1')

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Not authenticated' })
  })

  it('returns 401 without a signed-in session', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ storeId: null } as any)

    const res = await revoke('mcp-key-1')

    expect(res.status).toBe(401)
    expect(mockUserMcpKeys.revoke).not.toHaveBeenCalled()
  })

  it('returns a 403 from the API as a message', async () => {
    mockUserMcpKeys.revoke.mockRejectedValueOnce(new ForbiddenError('Forbidden'))

    const res = await revoke('mcp-key-1')

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  it('rethrows an unexpected error, for Next.js to answer with a 500', async () => {
    mockUserMcpKeys.revoke.mockRejectedValueOnce(new Error('unexpected'))

    await expect(revoke('mcp-key-1')).rejects.toThrow('unexpected')
  })
})
