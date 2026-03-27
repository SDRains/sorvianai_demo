import { NextResponse } from 'next/server'
import { deleteOneDriveTokens } from '@/lib/onedrive'
import { getSessionUserId } from '@/lib/session'

export async function POST() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    await deleteOneDriveTokens(userId)
    return NextResponse.json({ success: true })
}
