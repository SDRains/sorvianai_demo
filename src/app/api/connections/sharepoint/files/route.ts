import { NextRequest, NextResponse } from 'next/server'
import { getSharePointTokens, listSharePointSites, listSharePointFiles } from '@/lib/sharepoint'
import { getSessionUserId } from '@/lib/session'

export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getSharePointTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'SharePoint not connected' }, { status: 401 })
    }

    const siteId = request.nextUrl.searchParams.get('siteId')
    const folderId = request.nextUrl.searchParams.get('folderId') || 'root'
    const skipToken = request.nextUrl.searchParams.get('skipToken') || undefined

    try {
        // If no siteId, return list of sites
        if (!siteId) {
            const result = await listSharePointSites(userId)
            return NextResponse.json(result)
        }

        // Otherwise return files for the given site + folder
        const result = await listSharePointFiles(userId, siteId, folderId, skipToken)
        return NextResponse.json(result)
    } catch (err) {
        console.error('SharePoint listing error:', err)
        return NextResponse.json({ error: 'Failed to list content' }, { status: 500 })
    }
}
