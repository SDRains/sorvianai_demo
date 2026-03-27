import { NextRequest, NextResponse } from 'next/server'
import { getSlackTokens, listChannels, listMessages, sendMessage } from '@/lib/slack'
import { getSessionUserId } from '@/lib/session'

// GET: List channels or messages based on query params
export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getSlackTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Slack not connected' }, { status: 401 })
    }

    const channelId = request.nextUrl.searchParams.get('channelId')
    const cursor = request.nextUrl.searchParams.get('cursor') || undefined

    try {
        // No channelId → list channels
        if (!channelId) {
            const result = await listChannels(userId, cursor)
            return NextResponse.json(result)
        }

        // channelId → list messages
        const result = await listMessages(userId, channelId, cursor)
        return NextResponse.json(result)
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error('Slack data error:', message, err)
        return NextResponse.json({ error: 'Failed to load Slack data', details: message }, { status: 500 })
    }
}

// POST: Send a message to a channel
export async function POST(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getSlackTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Slack not connected' }, { status: 401 })
    }

    try {
        const body = await request.json()
        const { channelId, content } = body

        if (!channelId || !content) {
            return NextResponse.json({ error: 'channelId and content are required' }, { status: 400 })
        }

        const message = await sendMessage(userId, channelId, content)
        return NextResponse.json({ message })
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error('Slack send message error:', message, err)
        return NextResponse.json({ error: 'Failed to send message', details: message }, { status: 500 })
    }
}
