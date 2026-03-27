import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { storeDriveTokens } from '@/lib/google-drive'
import { getSessionUserId } from '@/lib/session'

interface GoogleTokenResponse {
    access_token: string
    refresh_token?: string
    token_type: string
    expires_in: number
    scope: string
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL!

    // Handle Google error responses
    if (error) {
        console.error('Google Drive OAuth error:', error)
        return NextResponse.redirect(`${baseUrl}?error=gdrive_oauth_error`)
    }

    // Validate required params
    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=gdrive_missing_params`)
    }

    // Validate CSRF state
    const cookieStore = await cookies()
    const storedState = cookieStore.get('gdrive_oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=gdrive_invalid_state`)
    }

    // Clean up state cookie
    cookieStore.delete('gdrive_oauth_state')

    try {
        // Exchange code for tokens
        const redirectUri = `${baseUrl}/api/connections/google-drive/callback`

        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: process.env.GOOGLE_CLIENT_ID!,
                client_secret: process.env.GOOGLE_CLIENT_SECRET!,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('Drive token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=gdrive_token_exchange`)
        }

        const tokens: GoogleTokenResponse = await tokenResponse.json()

        if (!tokens.refresh_token) {
            console.error('No refresh token received — user may need to revoke and re-consent')
            return NextResponse.redirect(`${baseUrl}?error=gdrive_no_refresh_token`)
        }

        // Get current user from session
        const userId = await getSessionUserId()
        if (!userId) {
            return NextResponse.redirect(`${baseUrl}?error=gdrive_not_logged_in`)
        }

        // Store tokens in database
        await storeDriveTokens(userId, {
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: Date.now() + tokens.expires_in * 1000,
        })

        // Redirect back to app — query param signals the client to navigate to Connections
        return NextResponse.redirect(`${baseUrl}?gdrive=connected`)
    } catch (err) {
        console.error('Drive OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=gdrive_server_error`)
    }
}
