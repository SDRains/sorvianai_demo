import { NextResponse } from 'next/server'
import { deleteSlackTokens } from '@/lib/slack'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteSlackTokens(userId)
    return NextResponse.json({ success: true })
}
