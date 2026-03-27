import { NextResponse } from 'next/server'
import { deleteSharePointTokens } from '@/lib/sharepoint'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteSharePointTokens(userId)
    return NextResponse.json({ success: true })
}
