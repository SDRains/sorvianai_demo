import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface TeamsTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number
}

export interface Team {
    id: string
    displayName: string
    description: string
}

export interface Channel {
    id: string
    displayName: string
    description: string
}

export interface TeamsMessage {
    id: string
    senderName: string
    body: string
    createdAt: string
}

export interface TeamsListResponse {
    teams?: Team[]
    channels?: Channel[]
    messages?: TeamsMessage[]
    nextLink?: string
}

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'teams'

export async function storeTeamsTokens(userId: string, tokens: TeamsTokens): Promise<void> {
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

export async function getTeamsTokens(userId: string): Promise<TeamsTokens | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null
    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
    }
}

export async function deleteTeamsTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

// ─── Token Refresh ───────────────────────────────────────────

const TEAMS_SCOPES = 'Team.ReadBasic.All Channel.ReadBasic.All ChannelMessage.Read.All ChannelMessage.Send offline_access'

async function refreshAccessToken(userId: string, refreshToken: string): Promise<TeamsTokens> {
    const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID!,
            client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
            scope: TEAMS_SCOPES,
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Teams token refresh failed: ${error}`)
    }

    const data = await response.json()

    const newTokens: TeamsTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
    }

    await storeTeamsTokens(userId, newTokens)
    return newTokens
}

export async function getValidAccessToken(userId: string): Promise<string> {
    const tokens = await getTeamsTokens(userId)
    if (!tokens) throw new Error('No Teams tokens found')

    if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken)
        return refreshed.accessToken
    }

    return tokens.accessToken
}

// ─── Teams Graph API ─────────────────────────────────────────

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

// ─── List Joined Teams ───────────────────────────────────────

interface GraphTeam {
    id: string
    displayName: string
    description: string | null
}

export async function listTeams(userId: string): Promise<Team[]> {
    const accessToken = await getValidAccessToken(userId)

    const response = await fetch(`${GRAPH_BASE}/me/joinedTeams?$select=id,displayName,description`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Teams API error: ${error}`)
    }

    const data = await response.json()

    return (data.value || []).map((t: GraphTeam) => ({
        id: t.id,
        displayName: t.displayName,
        description: t.description || '',
    }))
}

// ─── List Channels ───────────────────────────────────────────

interface GraphChannel {
    id: string
    displayName: string
    description: string | null
}

export async function listChannels(userId: string, teamId: string): Promise<Channel[]> {
    const accessToken = await getValidAccessToken(userId)

    const response = await fetch(`${GRAPH_BASE}/teams/${teamId}/channels?$select=id,displayName,description`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Teams channels API error: ${error}`)
    }

    const data = await response.json()

    return (data.value || []).map((c: GraphChannel) => ({
        id: c.id,
        displayName: c.displayName,
        description: c.description || '',
    }))
}

// ─── List Messages ───────────────────────────────────────────

interface GraphMessageBody {
    contentType: string
    content: string
}

interface GraphMessageFrom {
    user?: { displayName: string | null }
    application?: { displayName: string | null }
}

interface GraphMessage {
    id: string
    body: GraphMessageBody
    from: GraphMessageFrom | null
    createdDateTime: string
}

interface GraphMessagesResponse {
    value: GraphMessage[]
    '@odata.nextLink'?: string
}

export async function listMessages(
    userId: string,
    teamId: string,
    channelId: string,
    skipToken?: string,
): Promise<{ messages: TeamsMessage[]; nextLink?: string }> {
    const accessToken = await getValidAccessToken(userId)

    const url = skipToken
        ? skipToken
        : `${GRAPH_BASE}/teams/${teamId}/channels/${channelId}/messages?$top=25`

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Teams messages API error: ${error}`)
    }

    const data: GraphMessagesResponse = await response.json()

    return {
        messages: (data.value || []).map((m) => ({
            id: m.id,
            senderName: m.from?.user?.displayName || m.from?.application?.displayName || 'Unknown',
            body: m.body?.content || '',
            createdAt: m.createdDateTime,
        })),
        nextLink: data['@odata.nextLink'],
    }
}

// ─── Send Message ────────────────────────────────────────────

export async function sendMessage(
    userId: string,
    teamId: string,
    channelId: string,
    htmlContent: string,
): Promise<TeamsMessage> {
    const accessToken = await getValidAccessToken(userId)

    const response = await fetch(`${GRAPH_BASE}/teams/${teamId}/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            body: {
                contentType: 'html',
                content: htmlContent,
            },
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Teams send message error: ${error}`)
    }

    const m: GraphMessage = await response.json()

    return {
        id: m.id,
        senderName: m.from?.user?.displayName || 'You',
        body: m.body?.content || htmlContent,
        createdAt: m.createdDateTime,
    }
}

export { TEAMS_SCOPES }
