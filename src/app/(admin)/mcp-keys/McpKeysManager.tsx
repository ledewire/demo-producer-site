'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { McpApiKey } from '@ledewire/node'

interface Store {
  id: string
  name: string
}

interface Props {
  initialKeys: McpApiKey[]
  stores: Store[]
  currentStoreId: string
}

/**
 * The scopes worth naming: search is on for nearly every key, so it isn't listed. Purchase
 * can't be chosen here, but the list holds every key the user has, made anywhere.
 */
function scopeLabels(key: McpApiKey): string {
  const labels = [
    key.can_manage_content && 'Manage content',
    key.can_read_analytics && 'Read analytics',
    key.can_purchase && 'Purchase',
  ].filter(Boolean)
  return labels.length > 0 ? labels.join(', ') : 'Search only'
}

const headerCell = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'

export default function McpKeysManager({ initialKeys, stores, currentStoreId }: Props) {
  const router = useRouter()
  const [keys, setKeys] = useState(initialKeys)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [label, setLabel] = useState('')
  const [canManageContent, setCanManageContent] = useState(false)
  const [canReadAnalytics, setCanReadAnalytics] = useState(false)
  const [creating, setCreating] = useState(false)
  // The bearer credential, held only in this component's memory until it's dismissed.
  const [credential, setCredential] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmingKeyId, setConfirmingKeyId] = useState<string | null>(null)
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null)

  function storeName(storeId: string | null | undefined): string {
    if (!storeId) return 'No Store'
    return stores.find((s) => s.id === storeId)?.name ?? storeId
  }

  function resetForm() {
    setShowCreateForm(false)
    setLabel('')
    setCanManageContent(false)
    setCanReadAnalytics(false)
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setCreating(true)
    try {
      const res = await fetch('/api/mcp-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          can_manage_content: canManageContent,
          can_read_analytics: canReadAnalytics,
        }),
      })
      if (res.status === 401) {
        router.push('/login')
        return
      }
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Failed to create key')
        return
      }
      setCredential(`${data.key}:${data.secret}`)
      resetForm()
      const listRes = await fetch('/api/mcp-keys')
      if (listRes.ok) setKeys(await listRes.json())
    } catch {
      setError('Network error — please try again')
    } finally {
      setCreating(false)
    }
  }

  async function handleRevoke(key: McpApiKey) {
    setConfirmingKeyId(null)
    setError(null)
    setRevokingKeyId(key.id)
    try {
      const res = await fetch(`/api/mcp-keys/${encodeURIComponent(key.id)}`, { method: 'DELETE' })
      if (res.status === 401) {
        router.push('/login')
        return
      }
      if (res.ok) {
        setKeys((prev) => prev.filter((k) => k.id !== key.id))
      } else {
        const data = await res.json()
        setError(data.error ?? 'Failed to revoke key')
      }
    } catch {
      setError('Network error — please try again')
    } finally {
      setRevokingKeyId(null)
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-sm px-3 py-2"
        >
          {error}
        </p>
      )}

      {credential && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
          <p className="text-sm font-medium text-amber-800">
            MCP key created. Copy it now: the secret won&apos;t be shown again. Use it as{' '}
            <code>Authorization: Bearer &lt;key&gt;:&lt;secret&gt;</code>.
          </p>
          <p className="text-sm font-mono font-bold text-amber-900 select-all break-all">
            {credential}
          </p>
          <button
            onClick={() => setCredential(null)}
            className="text-sm text-amber-700 hover:text-amber-900 underline"
          >
            I&apos;ve saved the key
          </button>
        </div>
      )}

      {!showCreateForm ? (
        <button
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-xs text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
        >
          Create MCP key
        </button>
      ) : (
        <form
          onSubmit={handleCreate}
          noValidate
          className="bg-white border border-gray-200 rounded-lg p-4 space-y-4 max-w-md"
        >
          <h3 className="text-sm font-semibold text-gray-900">
            New MCP key for {storeName(currentStoreId)}
          </h3>
          <div>
            <label htmlFor="mcp-key-label" className="block text-sm font-medium text-gray-700">
              Label
            </label>
            <input
              id="mcp-key-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. publishing-agent"
              className="mt-1 block w-full rounded-md border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700">Scopes</legend>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={canManageContent}
                onChange={(e) => setCanManageContent(e.target.checked)}
              />
              Manage content
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={canReadAnalytics}
                onChange={(e) => setCanReadAnalytics(e.target.checked)}
              />
              Read analytics
            </label>
          </fieldset>
          <div className="flex space-x-3">
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 border border-transparent rounded-md shadow-xs text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm()
                setError(null)
              }}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {keys.length === 0 ? (
        <p className="text-sm text-gray-500">No MCP keys yet.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className={headerCell}>Label</th>
                <th className={headerCell}>Store</th>
                <th className={headerCell}>Scopes</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {keys.map((k) => {
                const isCurrent = k.store_id === currentStoreId
                return (
                  <tr key={k.id} className={isCurrent ? 'bg-indigo-50' : undefined}>
                    <td className="px-4 py-3 text-sm text-gray-800">{k.label}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {storeName(k.store_id)}
                      {isCurrent && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          Current Store
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{scopeLabels(k)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {confirmingKeyId === k.id ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-xs text-gray-500">
                            Revoke? Anything using it stops working.
                          </span>
                          <button
                            onClick={() => handleRevoke(k)}
                            aria-label={`Yes, revoke ${k.label}`}
                            className="text-xs text-red-600 hover:text-red-800 font-medium"
                          >
                            Yes
                          </button>
                          <button
                            onClick={() => setConfirmingKeyId(null)}
                            className="text-xs text-gray-500 hover:text-gray-700"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={() => setConfirmingKeyId(k.id)}
                          disabled={revokingKeyId === k.id}
                          aria-label={`Revoke ${k.label}`}
                          className="text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
                        >
                          {revokingKeyId === k.id ? 'Revoking…' : 'Revoke'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
