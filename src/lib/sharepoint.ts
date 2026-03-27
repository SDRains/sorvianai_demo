import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface SharePointTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number // Unix ms timestamp
}

export interface SharePointSite {
    id: string
    name: string
    displayName: string
    webUrl: string
}

export interface SharePointFile {
    id: string
    name: string
    isFolder: boolean
    mimeType: string
    modifiedTime: string
    size?: number
    webUrl?: string
}

export interface SharePointSitesResponse {
    sites: SharePointSite[]
}

export interface SharePointFilesResponse {
    files: SharePointFile[]
    nextLink?: string
}

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'sharepoint'

export async function storeSharePointTokens(userId: string, tokens: SharePointTokens): Promise<void> {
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

export async function getSharePointTokens(userId: string): Promise<SharePointTokens | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null
    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
    }
}

export async function deleteSharePointTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

export async function isSharePointConnected(userId: string): Promise<boolean> {
    await dbConnect()
    const count = await Connection.countDocuments({ userId, provider: PROVIDER })
    return count > 0
}

// ─── Token Refresh ───────────────────────────────────────────

async function refreshAccessToken(userId: string, refreshToken: string): Promise<SharePointTokens> {
    const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID!,
            client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
            scope: 'Sites.Read.All offline_access',
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`SharePoint token refresh failed: ${error}`)
    }

    const data = await response.json()

    const newTokens: SharePointTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
    }

    await storeSharePointTokens(userId, newTokens)

    return newTokens
}

// ─── Get Valid Access Token (auto-refresh) ───────────────────

export async function getValidAccessToken(userId: string): Promise<string> {
    const tokens = await getSharePointTokens(userId)
    if (!tokens) throw new Error('No SharePoint tokens found')

    if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken)
        return refreshed.accessToken
    }

    return tokens.accessToken
}

// ─── SharePoint Graph API ────────────────────────────────────

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

// ─── List Sites ──────────────────────────────────────────────

interface GraphSite {
    id: string
    name: string
    displayName: string
    webUrl: string
}

interface GraphSitesResponse {
    value: GraphSite[]
}

export async function listSharePointSites(userId: string): Promise<SharePointSitesResponse> {
    const accessToken = await getValidAccessToken(userId)

    const response = await fetch(`${GRAPH_BASE}/sites?search=*&$top=50&$select=id,name,displayName,webUrl`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`SharePoint sites API error: ${error}`)
    }

    const data: GraphSitesResponse = await response.json()

    return {
        sites: (data.value || []).map((site) => ({
            id: site.id,
            name: site.name,
            displayName: site.displayName,
            webUrl: site.webUrl,
        })),
    }
}

// ─── List Files in a Site's Drive ────────────────────────────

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

export async function listSharePointFiles(
    userId: string,
    siteId: string,
    folderId: string = 'root',
    skipToken?: string,
): Promise<SharePointFilesResponse> {
    const accessToken = await getValidAccessToken(userId)

    let url: string
    if (skipToken) {
        url = skipToken
    } else if (folderId === 'root') {
        url = `${GRAPH_BASE}/sites/${siteId}/drive/root/children?$top=50&$orderby=name&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file`
    } else {
        url = `${GRAPH_BASE}/sites/${siteId}/drive/items/${folderId}/children?$top=50&$orderby=name&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file`
    }

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`SharePoint files API error: ${error}`)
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
