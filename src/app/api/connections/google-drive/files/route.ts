import { NextRequest, NextResponse } from 'next/server'
import { getDriveTokens, listDriveFiles } from '@/lib/google-drive'
import { getSessionUserId } from '@/lib/session'

export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if Drive is connected
    const tokens = await getDriveTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Google Drive not connected' }, { status: 401 })
    }

    const folderId = request.nextUrl.searchParams.get('folderId') || 'root'
    const pageToken = request.nextUrl.searchParams.get('pageToken') || undefined

    try {
        const result = await listDriveFiles(userId, folderId, pageToken)
        return NextResponse.json(result)
    } catch (err) {
        console.error('Drive files listing error:', err)
        return NextResponse.json({ error: 'Failed to list files' }, { status: 500 })
    }
}
