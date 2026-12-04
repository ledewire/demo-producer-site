import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT')
  }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/lib/auth', () => ({ requireAuth: vi.fn() }))
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }))
vi.mock('@/lib/config', () => ({
  config: { ledewireBaseUrl: 'https://api-staging.ledewire.com' },
}))
vi.mock('@/lib/ledewire', () => import('@/__mocks__/ledewire-client'))

import { redirect } from 'next/navigation'
import { AuthError, ForbiddenError } from '@ledewire/node'
import { requireAuth } from '@/lib/auth'
import { getSession } from '@/lib/session'
import { mockUserMcpKeys } from '@/__mocks__/ledewire-client'
import { makeMcpKey } from '@/test/factories'
import McpKeysPage from './page'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireAuth).mockResolvedValue({ storeId: 'store-abc' })
  vi.mocked(getSession).mockResolvedValue({
    accessToken: 'tok',
    storeId: 'store-abc',
    stores: [{ id: 'store-abc', name: 'Daily Gazette', role: 'owner' }],
  } as any)
  mockUserMcpKeys.list.mockResolvedValue([])
})

describe('McpKeysPage', () => {
  it("lists the user's MCP keys, naming each key's Store", async () => {
    mockUserMcpKeys.list.mockResolvedValue([makeMcpKey({ label: 'Publishing agent' })])

    render(await McpKeysPage())

    expect(screen.getByRole('heading', { name: 'MCP keys' })).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Publishing agent/ })
    expect(row).toHaveTextContent('Daily Gazette')
    expect(row).toHaveTextContent('Current Store')
  })

  it("says the key works only with the MCP server and links the guide, on the configured API's host", async () => {
    render(await McpKeysPage())

    expect(screen.getByText('https://api-staging.ledewire.com/v1/mcp')).toBeInTheDocument()
    expect(screen.getByText(/only with the mcp server/i)).toBeInTheDocument()
    expect(screen.getByText(/an author.s key reaches only their own works/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /connect your store/i })).toHaveAttribute(
      'href',
      'https://api-staging.ledewire.com/docs/selling/how-to/connect-your-store',
    )
  })

  it('redirects to login when the API rejects the session token', async () => {
    mockUserMcpKeys.list.mockRejectedValue(new AuthError('expired'))

    await expect(McpKeysPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/login')
  })

  it('shows an inline message when listing the keys fails', async () => {
    mockUserMcpKeys.list.mockRejectedValue(new ForbiddenError('Invalid Role'))

    render(await McpKeysPage())

    expect(screen.getByText('API error: Invalid Role')).toBeInTheDocument()
  })
})
