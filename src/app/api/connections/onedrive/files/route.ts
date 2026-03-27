import { NextRequest, NextResponse } from 'next/server'
import { getOneDriveTokens, listOneDriveFiles } from '@/lib/onedrive'
import { getSessionUserId } from '@/lib/session'

export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if OneDrive is connected
    const tokens = await getOneDriveTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'OneDrive not connected' }, { status: 401 })
    }

    const folderId = request.nextUrl.searchParams.get('folderId') || 'root'
    const skipToken = request.nextUrl.searchParams.get('skipToken') || undefined

    try {
        const result = await listOneDriveFiles(userId, folderId, skipToken)
        return NextResponse.json(result)
    } catch (err) {
        console.error('OneDrive files listing error:', err)
        return NextResponse.json({ error: 'Failed to list files' }, { status: 500 })
    }
}
