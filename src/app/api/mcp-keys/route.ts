import { NextRequest, NextResponse } from 'next/server'
import { createMerchantClient } from '@/lib/ledewire'
import { requireAuthForRoute } from '@/lib/route-auth'
import { apiErrorResponse } from '@/lib/route-errors'

export async function GET() {
  const auth = await requireAuthForRoute()
  if (auth instanceof NextResponse) return auth

  try {
    const client = await createMerchantClient()
    const keys = await client.user.mcpKeys.list()
    return NextResponse.json(keys)
  } catch (err) {
    return apiErrorResponse(err)
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthForRoute()
  if (auth instanceof NextResponse) return auth
  const { storeId } = auth

  let body: { label?: unknown; can_manage_content?: unknown; can_read_analytics?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const label = typeof body.label === 'string' ? body.label.trim() : ''
  if (!label) {
    return NextResponse.json({ error: 'label is required' }, { status: 400 })
  }

  const canManageContent = body.can_manage_content === true
  const canReadAnalytics = body.can_read_analytics === true
  if (!canManageContent && !canReadAnalytics) {
    return NextResponse.json(
      { error: 'Choose at least one Store scope: Manage content or Read analytics' },
      { status: 400 },
    )
  }

  try {
    const client = await createMerchantClient()
    // The key is bound to the Store chosen at sign-in, never to one named in the request,
    // and never gets can_purchase: a merchant session cannot mint a key that spends.
    const result = await client.user.mcpKeys.create({
      label,
      store_id: storeId,
      can_manage_content: canManageContent,
      can_read_analytics: canReadAnalytics,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return apiErrorResponse(err)
  }
}
