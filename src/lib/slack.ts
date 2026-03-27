import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface SlackTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number
}

export interface SlackChannel {
    id: string
    name: string
    topic: string
    purpose: string
    numMembers: number
}

export interface SlackMessage {
    id: string
    senderName: string
    text: string
    createdAt: string
}

// ─── Scopes ─────────────────────────────────────────────────

export const SLACK_SCOPES = 'channels:read,channels:history,chat:write,users:read'

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'slack'

export async function storeSlackTokens(userId: string, tokens: SlackTokens): Promise<void> {
    await dbConnect()
    await Connection.findOneAndUpdate(
        { userId, provider: PROVIDER },
        {
            userId,
            provider: PROVIDER,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresAt: new Date(tokens.expiresAt),
        },
        { upsert: true, new: true },
    )
}

export async function getSlackTokens(userId: string): Promise<SlackTokens | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null
    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
    }
}

export async function deleteSlackTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

// ─── Token Refresh ───────────────────────────────────────────

async function refreshAccessToken(userId: string, refreshToken: string): Promise<SlackTokens> {
    const response = await fetch('https://slack.com/api/oauth.v2.exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.SLACK_CLIENT_ID!,
            client_secret: process.env.SLACK_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Slack token refresh failed: ${error}`)
    }

    const data = await response.json()
    if (!data.ok) throw new Error(`Slack token refresh error: ${data.error}`)

    const newTokens: SlackTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: data.exp ? data.exp * 1000 : Date.now() + 12 * 60 * 60 * 1000,
    }

    await storeSlackTokens(userId, newTokens)
    return newTokens
}

export async function getValidAccessToken(userId: string): Promise<string> {
    const tokens = await getSlackTokens(userId)
    if (!tokens) throw new Error('No Slack tokens found')

    // Slack bot tokens don't expire by default.
    // If token rotation is enabled (refreshToken !== 'none'), handle refresh.
    if (tokens.refreshToken !== 'none' && tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken)
        return refreshed.accessToken
    }

    return tokens.accessToken
}

// ─── User Name Resolution ───────────────────────────────────

// Module-level cache for user ID → display name (cleared on server restart)
const userNameCache = new Map<string, string>()

async function resolveUserName(accessToken: string, userId: string): Promise<string> {
    if (userNameCache.has(userId)) return userNameCache.get(userId)!

    const response = await fetch(`https://slack.com/api/users.info?user=${userId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) return 'Unknown'

    const data = await response.json()
    if (!data.ok) return 'Unknown'

    const name = data.user?.real_name || data.user?.name || 'Unknown'
    userNameCache.set(userId, name)
    return name
}

// ─── Slack Web API ──────────────────────────────────────────

// ─── List Channels ──────────────────────────────────────────

interface SlackConversationsListResponse {
    ok: boolean
    channels: {
        id: string
        name: string
        topic: { value: string }
        purpose: { value: string }
        num_members: number
    }[]
    response_metadata?: { next_cursor?: string }
    error?: string
}

export async function listChannels(
    userId: string,
    cursor?: string,
): Promise<{ channels: SlackChannel[]; nextCursor?: string }> {
    const accessToken = await getValidAccessToken(userId)

    const params = new URLSearchParams({
        types: 'public_channel,private_channel',
        limit: '200',
        exclude_archived: 'true',
    })
    if (cursor) params.set('cursor', cursor)

    const response = await fetch(`https://slack.com/api/conversations.list?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Slack channels API error: ${error}`)
    }

    const data: SlackConversationsListResponse = await response.json()
    if (!data.ok) throw new Error(`Slack API error: ${data.error}`)

    return {
        channels: (data.channels || []).map((c) => ({
            id: c.id,
            name: c.name,
            topic: c.topic?.value || '',
            purpose: c.purpose?.value || '',
            numMembers: c.num_members || 0,
        })),
        nextCursor: data.response_metadata?.next_cursor || undefined,
    }
}

// ─── List Messages (Channel History) ────────────────────────

interface SlackHistoryResponse {
    ok: boolean
    messages: {
        type: string
        user?: string
        text: string
        ts: string
        thread_ts?: string
    }[]
    has_more: boolean
    response_metadata?: { next_cursor?: string }
    error?: string
}

export async function listMessages(
    userId: string,
    channelId: string,
    cursor?: string,
): Promise<{ messages: SlackMessage[]; nextCursor?: string; hasMore: boolean }> {
    const accessToken = await getValidAccessToken(userId)

    const params = new URLSearchParams({
        channel: channelId,
        limit: '25',
    })
    if (cursor) params.set('cursor', cursor)

    const response = await fetch(`https://slack.com/api/conversations.history?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Slack messages API error: ${error}`)
    }

    const data: SlackHistoryResponse = await response.json()
    if (!data.ok) throw new Error(`Slack API error: ${data.error}`)

    // Resolve user IDs to display names
    const rawMessages = data.messages || []
    const userIds = [...new Set(rawMessages.map((m) => m.user).filter(Boolean))] as string[]

    // Batch resolve (leverages cache for repeat lookups)
    await Promise.all(userIds.map((uid) => resolveUserName(accessToken, uid)))

    // Slack returns newest-first; reverse so oldest appears at top
    const messages: SlackMessage[] = rawMessages.reverse().map((m) => ({
        id: m.ts,
        senderName: m.user ? (userNameCache.get(m.user) || 'Unknown') : 'System',
        text: m.text || '',
        createdAt: new Date(parseFloat(m.ts) * 1000).toISOString(),
    }))

    return {
        messages,
        nextCursor: data.response_metadata?.next_cursor || undefined,
        hasMore: data.has_more || false,
    }
}

// ─── Send Message ───────────────────────────────────────────

export async function sendMessage(
    userId: string,
    channelId: string,
    text: string,
): Promise<SlackMessage> {
    const accessToken = await getValidAccessToken(userId)

    const response = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            channel: channelId,
            text,
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Slack send message error: ${error}`)
    }

    const data = await response.json()
    if (!data.ok) throw new Error(`Slack API error: ${data.error}`)

    const ts = data.ts || data.message?.ts || '0'

    return {
        id: ts,
        senderName: 'You',
        text: data.message?.text || text,
        createdAt: new Date(parseFloat(ts) * 1000).toISOString(),
    }
}
