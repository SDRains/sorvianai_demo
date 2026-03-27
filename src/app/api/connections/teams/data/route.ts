import { NextRequest, NextResponse } from 'next/server'
import { getTeamsTokens, listTeams, listChannels, listMessages, sendMessage } from '@/lib/teams'
import { getSessionUserId } from '@/lib/session'

// GET: List teams, channels, or messages based on query params
export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getTeamsTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Teams not connected' }, { status: 401 })
    }

    const teamId = request.nextUrl.searchParams.get('teamId')
    const channelId = request.nextUrl.searchParams.get('channelId')
    const skipToken = request.nextUrl.searchParams.get('skipToken') || undefined

    try {
        // No params → list teams
        if (!teamId) {
            const teams = await listTeams(userId)
            return NextResponse.json({ teams })
        }

        // teamId only → list channels
        if (!channelId) {
            const channels = await listChannels(userId, teamId)
            return NextResponse.json({ channels })
        }

        // teamId + channelId → list messages
        const result = await listMessages(userId, teamId, channelId, skipToken)
        return NextResponse.json(result)
    } catch (err) {
        console.error('Teams data error:', err)
        return NextResponse.json({ error: 'Failed to load Teams data' }, { status: 500 })
    }
}

// POST: Send a message to a channel
export async function POST(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getTeamsTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Teams not connected' }, { status: 401 })
    }

    try {
        const body = await request.json()
        const { teamId, channelId, content } = body

        if (!teamId || !channelId || !content) {
            return NextResponse.json({ error: 'teamId, channelId, and content are required' }, { status: 400 })
        }

        const message = await sendMessage(userId, teamId, channelId, content)
        return NextResponse.json({ message })
    } catch (err) {
        console.error('Teams send message error:', err)
        return NextResponse.json({ error: 'Failed to send message' }, { status: 500 })
    }
}
