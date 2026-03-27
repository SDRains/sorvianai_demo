import { NextResponse } from 'next/server'
import { deleteDriveTokens } from '@/lib/google-drive'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteDriveTokens(userId)
    return NextResponse.json({ success: true })
}
