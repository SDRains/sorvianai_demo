import { NextResponse } from 'next/server'
import { deleteTeamsTokens } from '@/lib/teams'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteTeamsTokens(userId)
    return NextResponse.json({ success: true })
}
