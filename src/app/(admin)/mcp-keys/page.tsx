import { redirect } from 'next/navigation'
import { AuthError, LedewireError } from '@ledewire/node'
import type { McpApiKey } from '@ledewire/node'
import { requireAuth } from '@/lib/auth'
import { config } from '@/lib/config'
import { createMerchantClient } from '@/lib/ledewire'
import { getSession } from '@/lib/session'
import McpKeysManager from './McpKeysManager'

export default async function McpKeysPage() {
  const { storeId } = await requireAuth()
  const session = await getSession()
  const stores = (session.stores ?? []).map(({ id, name }) => ({ id, name }))

  let keys: McpApiKey[]
  try {
    const client = await createMerchantClient()
    keys = await client.user.mcpKeys.list()
  } catch (err) {
    if (err instanceof AuthError) redirect('/login')
    if (err instanceof LedewireError) {
      return <p className="text-red-600 text-sm">API error: {err.message}</p>
    }
    throw err
  }

  const mcpServerUrl = `${config.ledewireBaseUrl}/v1/mcp`
  const guideUrl = `${config.ledewireBaseUrl}/docs/selling/how-to/connect-your-store`

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">MCP keys</h1>
        <p className="text-sm text-gray-600">
          A Store-scoped MCP key lets a script, server or MCP client use the Seller tools for this
          Store: registering and updating content, and reading sales. It works only with the MCP
          server, at <code className="font-mono">{mcpServerUrl}</code>, not with the REST API.
        </p>
        <p className="text-sm text-gray-600">
          An author&apos;s key reaches only their own works, and its analytics cover only their own
          content. Scopes can&apos;t be changed later: to change one, revoke the key and create
          another.{' '}
          <a href={guideUrl} className="text-indigo-600 hover:text-indigo-800 underline">
            Connect your Store
          </a>
        </p>
      </div>
      <McpKeysManager initialKeys={keys} stores={stores} currentStoreId={storeId} />
    </div>
  )
}
