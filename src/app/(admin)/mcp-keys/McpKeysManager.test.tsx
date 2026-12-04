import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import McpKeysManager from './McpKeysManager'
import { makeMcpKey } from '@/test/factories'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const mockPush = vi.fn()
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

const stores = [
  { id: 'store-abc', name: 'Daily Gazette', role: 'owner' as const },
  { id: 'store-xyz', name: 'Weekly Review', role: 'author' as const },
]

function renderManager(keys = [makeMcpKey()]) {
  return render(<McpKeysManager initialKeys={keys} stores={stores} currentStoreId="store-abc" />)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('McpKeysManager list', () => {
  it("shows each key's label, Store and scopes", () => {
    renderManager([
      makeMcpKey({
        label: 'Publishing agent',
        store_id: 'store-xyz',
        can_manage_content: true,
        can_read_analytics: true,
      }),
    ])

    const row = screen.getByRole('row', { name: /Publishing agent/ })
    expect(within(row).getByText('Weekly Review')).toBeInTheDocument()
    expect(within(row).getByText('Manage content, Read analytics')).toBeInTheDocument()
  })

  it('marks the keys for the current Store, and only those', () => {
    renderManager([
      makeMcpKey({ id: 'k1', label: 'Here', store_id: 'store-abc' }),
      makeMcpKey({ id: 'k2', label: 'Elsewhere', store_id: 'store-xyz' }),
    ])

    const here = screen.getByRole('row', { name: /Here/ })
    const elsewhere = screen.getByRole('row', { name: /Elsewhere/ })
    expect(within(here).getByText('Current Store')).toBeInTheDocument()
    expect(within(elsewhere).queryByText('Current Store')).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no keys', () => {
    renderManager([])

    expect(screen.getByText(/no mcp keys yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const createdKey = {
  id: 'mcp-key-new',
  key: 'mcpk_new',
  secret: 'shown-once-secret',
  label: 'Content bot',
  can_search: true,
  can_purchase: false,
  store_id: 'store-abc',
  can_manage_content: true,
  can_read_analytics: false,
}

async function fillAndSubmit(label: string, scopes: Array<RegExp>) {
  await userEvent.click(screen.getByRole('button', { name: /create mcp key/i }))
  await userEvent.type(screen.getByLabelText(/label/i), label)
  for (const scope of scopes) await userEvent.click(screen.getByRole('checkbox', { name: scope }))
  await userEvent.click(screen.getByRole('button', { name: /^create$/i }))
}

describe('McpKeysManager create', () => {
  it('creates a key for the chosen scopes and shows <key>:<secret> once', async () => {
    const {
      id,
      label,
      store_id,
      can_search,
      can_purchase,
      can_manage_content,
      can_read_analytics,
    } = createdKey
    mockFetch.mockReturnValueOnce(jsonResponse(createdKey, 201)).mockReturnValueOnce(
      jsonResponse([
        makeMcpKey({
          id,
          label,
          store_id,
          can_search,
          can_purchase,
          can_manage_content,
          can_read_analytics,
        }),
      ]),
    )
    renderManager([])

    await fillAndSubmit('Content bot', [/manage content/i])

    expect(mockFetch).toHaveBeenNthCalledWith(1, '/api/mcp-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: 'Content bot',
        can_manage_content: true,
        can_read_analytics: false,
      }),
    })
    await waitFor(() => expect(screen.getByText('mcpk_new:shown-once-secret')).toBeInTheDocument())
    expect(screen.getByText(/won.t be shown again/i)).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Content bot/ })).toBeInTheDocument()
  })

  it('removes the secret from the page once dismissed, and the list never shows it', async () => {
    mockFetch
      .mockReturnValueOnce(jsonResponse(createdKey, 201))
      .mockReturnValueOnce(jsonResponse([makeMcpKey({ id: 'mcp-key-new', key: 'mcpk_new' })]))
    renderManager([])
    await fillAndSubmit('Content bot', [/manage content/i, /read analytics/i])
    await waitFor(() => expect(screen.getByText(/shown-once-secret/)).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: /i.ve saved the key/i }))

    expect(screen.queryByText(/shown-once-secret/)).not.toBeInTheDocument()
  })

  it("shows the API's refusal as a message", async () => {
    mockFetch.mockReturnValueOnce(jsonResponse({ error: 'Forbidden' }, 403))
    renderManager([])

    await fillAndSubmit('Content bot', [/manage content/i])

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Forbidden'))
    expect(screen.queryByText(/won.t be shown again/i)).not.toBeInTheDocument()
  })

  it('shows a message when the request fails to send', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderManager([])

    await fillAndSubmit('Content bot', [/manage content/i])

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/network error/i))
  })

  it('sends the user to login when the session has expired', async () => {
    mockFetch.mockReturnValueOnce(jsonResponse({ error: 'Not authenticated' }, 401))
    renderManager([])

    await fillAndSubmit('Content bot', [/manage content/i])

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/login'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('McpKeysManager revoke', () => {
  const key = makeMcpKey({ id: 'mcp-key-1', label: 'Old bot' })

  async function confirmRevoke() {
    await userEvent.click(screen.getByRole('button', { name: 'Revoke Old bot' }))
    expect(mockFetch).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, revoke Old bot' }))
  }

  it('revokes a key after an inline confirm, and removes it from the list', async () => {
    mockFetch.mockReturnValueOnce(jsonResponse({ ok: true }))
    renderManager([key])

    await confirmRevoke()

    expect(mockFetch).toHaveBeenCalledWith('/api/mcp-keys/mcp-key-1', { method: 'DELETE' })
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /Old bot/ })).not.toBeInTheDocument(),
    )
  })

  it('does nothing when the confirm is cancelled', async () => {
    renderManager([key])

    await userEvent.click(screen.getByRole('button', { name: 'Revoke Old bot' }))
    await userEvent.click(screen.getByRole('button', { name: 'No' }))

    expect(mockFetch).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Revoke Old bot' })).toBeInTheDocument()
  })

  it('keeps the key and shows a message when the revoke is refused', async () => {
    mockFetch.mockReturnValueOnce(jsonResponse({ error: 'Not found' }, 404))
    renderManager([key])

    await confirmRevoke()

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Not found'))
    expect(screen.getByRole('row', { name: /Old bot/ })).toBeInTheDocument()
  })

  it('sends the user to login when the session has expired', async () => {
    mockFetch.mockReturnValueOnce(jsonResponse({ error: 'Not authenticated' }, 401))
    renderManager([key])

    await confirmRevoke()

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/login'))
  })
})
