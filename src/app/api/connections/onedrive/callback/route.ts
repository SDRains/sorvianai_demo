import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { storeOneDriveTokens } from '@/lib/onedrive'
import { getSessionUserId } from '@/lib/session'

interface MicrosoftTokenResponse {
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

    // Handle Microsoft error responses
    if (error) {
        const errorDescription = searchParams.get('error_description')
        console.error('OneDrive OAuth error:', error, errorDescription)
        return NextResponse.redirect(`${baseUrl}?error=onedrive_oauth_error`)
    }

    // Validate required params
    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=onedrive_missing_params`)
    }

    // Validate CSRF state
    const cookieStore = await cookies()
    const storedState = cookieStore.get('onedrive_oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=onedrive_invalid_state`)
    }

    // Clean up state cookie
    cookieStore.delete('onedrive_oauth_state')

    try {
        // Exchange code for tokens
        const redirectUri = `${baseUrl}/api/connections/onedrive/callback`

        const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: process.env.MICROSOFT_CLIENT_ID!,
                client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
                scope: 'Files.Read offline_access',
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('OneDrive token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=onedrive_token_exchange`)
        }

        const tokens: MicrosoftTokenResponse = await tokenResponse.json()

        if (!tokens.refresh_token) {
            console.error('No refresh token received from Microsoft')
            return NextResponse.redirect(`${baseUrl}?error=onedrive_no_refresh_token`)
        }

        // Get current user from session
        const userId = await getSessionUserId()
        if (!userId) {
            return NextResponse.redirect(`${baseUrl}?error=onedrive_not_logged_in`)
        }

        // Store tokens in database
        await storeOneDriveTokens(userId, {
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: Date.now() + tokens.expires_in * 1000,
        })

        // Redirect back to app
        return NextResponse.redirect(`${baseUrl}?onedrive=connected`)
    } catch (err) {
        console.error('OneDrive OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=onedrive_server_error`)
    }
}
