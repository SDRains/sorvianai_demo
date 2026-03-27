import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { storeTeamsTokens, TEAMS_SCOPES } from '@/lib/teams'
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

    if (error) {
        const errorDescription = searchParams.get('error_description')
        console.error('Teams OAuth error:', error, errorDescription)
        return NextResponse.redirect(`${baseUrl}?error=teams_oauth_error`)
    }

    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=teams_missing_params`)
    }

    const cookieStore = await cookies()
    const storedState = cookieStore.get('teams_oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=teams_invalid_state`)
    }

    cookieStore.delete('teams_oauth_state')

    try {
        const redirectUri = `${baseUrl}/api/connections/teams/callback`

        const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: process.env.MICROSOFT_CLIENT_ID!,
                client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
                scope: TEAMS_SCOPES,
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('Teams token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=teams_token_exchange`)
        }

        const tokens: MicrosoftTokenResponse = await tokenResponse.json()

        if (!tokens.refresh_token) {
            return NextResponse.redirect(`${baseUrl}?error=teams_no_refresh_token`)
        }

        const userId = await getSessionUserId()
        if (!userId) {
            return NextResponse.redirect(`${baseUrl}?error=teams_not_logged_in`)
        }

        await storeTeamsTokens(userId, {
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: Date.now() + tokens.expires_in * 1000,
        })

        return NextResponse.redirect(`${baseUrl}?teams=connected`)
    } catch (err) {
        console.error('Teams OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=teams_server_error`)
    }
}
