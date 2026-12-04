import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError, ForbiddenError, LedewireError } from '@ledewire/node'

vi.mock('@/lib/ledewire', () => import('@/__mocks__/ledewire-client'))
vi.mock('@/lib/session', () => ({
  getSession: vi.fn().mockResolvedValue({ accessToken: 'tok', storeId: 'store-abc' }),
}))

import { mockUserMcpKeys } from '@/__mocks__/ledewire-client'
import { getSession } from '@/lib/session'
import { makeMcpKey } from '@/test/factories'
import { GET, POST } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({ accessToken: 'tok', storeId: 'store-abc' } as any)
})

describe('GET /api/mcp-keys', () => {
  it("returns the user's MCP keys", async () => {
    const key = makeMcpKey()
    mockUserMcpKeys.list.mockResolvedValueOnce([key])

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([key])
  })

  it('returns 401 without a signed-in session', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ storeId: null } as any)

    const res = await GET()

    expect(res.status).toBe(401)
    expect(mockUserMcpKeys.list).not.toHaveBeenCalled()
  })

  it("passes an API refusal through as a message with the API's status", async () => {
    mockUserMcpKeys.list.mockRejectedValueOnce(new ForbiddenError('Invalid Role'))

    const res = await GET()

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Invalid Role' })
  })

  it('returns 401 when the API rejects the session token', async () => {
    mockUserMcpKeys.list.mockRejectedValueOnce(new AuthError('expired'))

    const res = await GET()

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Not authenticated' })
  })

  it("returns any other API error with the API's status", async () => {
    mockUserMcpKeys.list.mockRejectedValueOnce(new LedewireError('Service unavailable', 503))

    const res = await GET()

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'Service unavailable' })
  })

  it('rethrows an unexpected error, for Next.js to answer with a 500', async () => {
    mockUserMcpKeys.list.mockRejectedValueOnce(new Error('unexpected'))

    await expect(GET()).rejects.toThrow('unexpected')
  })
})

describe('POST /api/mcp-keys', () => {
  function makeRequest(body: unknown) {
    return new NextRequest('http://localhost/api/mcp-keys', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const created = {
    id: 'mcp-key-2',
    key: 'mcpk_new',
    secret: 'shown-once',
    label: 'Publishing agent',
    can_search: true,
    can_purchase: false,
    store_id: 'store-abc',
    can_manage_content: true,
    can_read_analytics: true,
  }

  it("creates a key for the session's Store, ignoring any store_id or can_purchase in the body", async () => {
    mockUserMcpKeys.create.mockResolvedValueOnce(created)

    const res = await POST(
      makeRequest({
        label: 'Publishing agent',
        can_manage_content: true,
        can_read_analytics: true,
        store_id: 'someone-elses-store',
        can_purchase: true,
      }),
    )

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual(created)
    expect(mockUserMcpKeys.create).toHaveBeenCalledWith({
      label: 'Publishing agent',
      store_id: 'store-abc',
      can_manage_content: true,
      can_read_analytics: true,
    })
  })

  it('creates a key with only one Store scope', async () => {
    mockUserMcpKeys.create.mockResolvedValueOnce({ ...created, can_read_analytics: false })

    const res = await POST(makeRequest({ label: 'Content bot', can_manage_content: true }))

    expect(res.status).toBe(201)
    expect(mockUserMcpKeys.create).toHaveBeenCalledWith({
      label: 'Content bot',
      store_id: 'store-abc',
      can_manage_content: true,
      can_read_analytics: false,
    })
  })

  it('returns 400 on an invalid JSON body', async () => {
    const res = await POST(makeRequest('not-json'))

    expect(res.status).toBe(400)
    expect(mockUserMcpKeys.create).not.toHaveBeenCalled()
  })

  it('returns 400 when the label is missing or blank', async () => {
    const res = await POST(makeRequest({ label: '  ', can_manage_content: true }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/label/i)
    expect(mockUserMcpKeys.create).not.toHaveBeenCalled()
  })

  it('returns 400 when no Store scope is chosen', async () => {
    const res = await POST(makeRequest({ label: 'Nothing', can_manage_content: 'yes' }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/scope/i)
    expect(mockUserMcpKeys.create).not.toHaveBeenCalled()
  })

  it('returns 401 without a signed-in session', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({ storeId: null } as any)

    const res = await POST(makeRequest({ label: 'x', can_manage_content: true }))

    expect(res.status).toBe(401)
    expect(mockUserMcpKeys.create).not.toHaveBeenCalled()
  })

  it("returns the API's 403 as a message when the user doesn't own or author the Store", async () => {
    mockUserMcpKeys.create.mockRejectedValueOnce(new ForbiddenError('Forbidden'))

    const res = await POST(makeRequest({ label: 'x', can_manage_content: true }))

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  it("returns an API validation error as a message with the API's status", async () => {
    mockUserMcpKeys.create.mockRejectedValueOnce(new LedewireError('label is too long', 422))

    const res = await POST(makeRequest({ label: 'x', can_read_analytics: true }))

    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'label is too long' })
  })

  it('rethrows an unexpected error, for Next.js to answer with a 500', async () => {
    mockUserMcpKeys.create.mockRejectedValueOnce(new Error('unexpected'))

    await expect(POST(makeRequest({ label: 'x', can_manage_content: true }))).rejects.toThrow(
      'unexpected',
    )
  })
})
