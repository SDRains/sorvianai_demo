import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface OneDriveTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number // Unix ms timestamp
}

export interface OneDriveFile {
    id: string
    name: string
    isFolder: boolean
    mimeType: string
    modifiedTime: string
    size?: number
    webUrl?: string
}

export interface OneDriveListResponse {
    files: OneDriveFile[]
    nextLink?: string
}

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'onedrive'

export async function storeOneDriveTokens(userId: string, tokens: OneDriveTokens): Promise<void> {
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

export async function getOneDriveTokens(userId: string): Promise<OneDriveTokens | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null
    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
    }
}

export async function deleteOneDriveTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

export async function isOneDriveConnected(userId: string): Promise<boolean> {
    await dbConnect()
    const count = await Connection.countDocuments({ userId, provider: PROVIDER })
    return count > 0
}

// ─── Token Refresh ───────────────────────────────────────────

async function refreshAccessToken(userId: string, refreshToken: string): Promise<OneDriveTokens> {
    const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID!,
            client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
            scope: 'Files.Read offline_access',
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`OneDrive token refresh failed: ${error}`)
    }

    const data = await response.json()

    const newTokens: OneDriveTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
    }

    await storeOneDriveTokens(userId, newTokens)

    return newTokens
}

// ─── Get Valid Access Token (auto-refresh) ───────────────────

export async function getValidAccessToken(userId: string): Promise<string> {
    const tokens = await getOneDriveTokens(userId)
    if (!tokens) throw new Error('No OneDrive tokens found')

    // Refresh if expiring within 5 minutes
    if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken)
        return refreshed.accessToken
    }

    return tokens.accessToken
}

// ─── OneDrive Graph API ──────────────────────────────────────

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

interface GraphDriveItem {
    id: string
    name: string
    lastModifiedDateTime: string
    size?: number
    webUrl?: string
    folder?: { childCount: number }
    file?: { mimeType: string }
}

interface GraphListResponse {
    value: GraphDriveItem[]
    '@odata.nextLink'?: string
}

export async function listOneDriveFiles(
    userId: string,
    folderId: string = 'root',
    skipToken?: string,
): Promise<OneDriveListResponse> {
    const accessToken = await getValidAccessToken(userId)

    let url: string
    if (skipToken) {
        url = skipToken
    } else if (folderId === 'root') {
        url = `${GRAPH_BASE}/me/drive/root/children?$top=50&$orderby=name&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file`
    } else {
        url = `${GRAPH_BASE}/me/drive/items/${folderId}/children?$top=50&$orderby=name&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file`
    }

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`OneDrive API error: ${error}`)
    }

    const data: GraphListResponse = await response.json()

    return {
        files: (data.value || []).map((item) => ({
            id: item.id,
            name: item.name,
            isFolder: !!item.folder,
            mimeType: item.file?.mimeType || (item.folder ? 'folder' : 'unknown'),
            modifiedTime: item.lastModifiedDateTime,
            size: item.size,
            webUrl: item.webUrl,
        })),
        nextLink: data['@odata.nextLink'],
    }
}
