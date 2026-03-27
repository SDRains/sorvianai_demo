import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface DriveTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number // Unix ms timestamp
}

export interface DriveFile {
    id: string
    name: string
    mimeType: string
    modifiedTime: string
    size?: string
    iconLink?: string
    webViewLink?: string
    parents?: string[]
}

export interface DriveListResponse {
    files: DriveFile[]
    nextPageToken?: string
}

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'google-drive'

export async function storeDriveTokens(userId: string, tokens: DriveTokens): Promise<void> {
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

export async function getDriveTokens(userId: string): Promise<DriveTokens | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null
    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
    }
}

export async function deleteDriveTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

export async function isDriveConnected(userId: string): Promise<boolean> {
    await dbConnect()
    const count = await Connection.countDocuments({ userId, provider: PROVIDER })
    return count > 0
}

// ─── Token Refresh ───────────────────────────────────────────

async function refreshAccessToken(userId: string, refreshToken: string): Promise<DriveTokens> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.GOOGLE_CLIENT_ID!,
            client_secret: process.env.GOOGLE_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Token refresh failed: ${error}`)
    }

    const data = await response.json()

    const newTokens: DriveTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
    }

    // Persist refreshed tokens
    await storeDriveTokens(userId, newTokens)

    return newTokens
}

// ─── Get Valid Access Token (auto-refresh) ───────────────────

export async function getValidAccessToken(userId: string): Promise<string> {
    const tokens = await getDriveTokens(userId)
    if (!tokens) throw new Error('No Drive tokens found')

    // Refresh if expiring within 5 minutes
    if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken)
        return refreshed.accessToken
    }

    return tokens.accessToken
}

// ─── Drive API ───────────────────────────────────────────────

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files'
const FOLDER_MIME = 'application/vnd.google-apps.folder'

export async function listDriveFiles(
    userId: string,
    folderId: string = 'root',
    pageToken?: string,
): Promise<DriveListResponse> {
    const accessToken = await getValidAccessToken(userId)

    const params = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false`,
        fields: 'nextPageToken, files(id, name, mimeType, modifiedTime, size, iconLink, webViewLink, parents)',
        orderBy: 'folder,name',
        pageSize: '50',
    })

    if (pageToken) {
        params.set('pageToken', pageToken)
    }

    const response = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Drive API error: ${error}`)
    }

    const data = await response.json()

    return {
        files: (data.files || []).map((f: Record<string, unknown>) => ({
            id: f.id as string,
            name: f.name as string,
            mimeType: f.mimeType as string,
            modifiedTime: f.modifiedTime as string,
            size: f.size as string | undefined,
            iconLink: f.iconLink as string | undefined,
            webViewLink: f.webViewLink as string | undefined,
            parents: f.parents as string[] | undefined,
        })),
        nextPageToken: data.nextPageToken,
    }
}

export { FOLDER_MIME }
