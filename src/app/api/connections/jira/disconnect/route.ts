import { NextResponse } from 'next/server'
import { deleteJiraTokens } from '@/lib/jira'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteJiraTokens(userId)
    return NextResponse.json({ success: true })
}
