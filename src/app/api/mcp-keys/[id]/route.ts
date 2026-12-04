import { NextRequest, NextResponse } from 'next/server'
import { createMerchantClient } from '@/lib/ledewire'
import { requireAuthForRoute } from '@/lib/route-auth'
import { apiErrorResponse } from '@/lib/route-errors'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthForRoute()
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  try {
    const client = await createMerchantClient()
    await client.user.mcpKeys.revoke(id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiErrorResponse(err)
  }
}
