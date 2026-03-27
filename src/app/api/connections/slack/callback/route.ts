import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { storeSlackTokens } from '@/lib/slack'
import { getSessionUserId } from '@/lib/session'

interface SlackTokenResponse {
    ok: boolean
    access_token: string
    token_type: string
    scope: string
    bot_user_id: string
    app_id: string
    team: { id: string; name: string }
    authed_user: { id: string }
    refresh_token?: string
    expires_in?: number
    error?: string
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL!

    if (error) {
        console.error('Slack OAuth error:', error)
        return NextResponse.redirect(`${baseUrl}?error=slack_oauth_error`)
    }

    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=slack_missing_params`)
    }

    const cookieStore = await cookies()
    const storedState = cookieStore.get('slack_oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=slack_invalid_state`)
    }

    cookieStore.delete('slack_oauth_state')

    try {
        const redirectUri = `${baseUrl}/api/connections/slack/callback`

        const tokenResponse = await fetch('https://slack.com/api/oauth.v2.access', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: process.env.SLACK_CLIENT_ID!,
                client_secret: process.env.SLACK_CLIENT_SECRET!,
                redirect_uri: redirectUri,
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('Slack token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=slack_token_exchange`)
        }

        const tokens: SlackTokenResponse = await tokenResponse.json()

        if (!tokens.ok) {
            console.error('Slack token exchange error:', tokens.error)
            return NextResponse.redirect(`${baseUrl}?error=slack_token_exchange`)
        }

        const userId = await getSessionUserId()
        if (!userId) {
            return NextResponse.redirect(`${baseUrl}?error=slack_not_logged_in`)
        }

        // Slack bot tokens don't expire by default.
        // If token rotation is enabled, we get refresh_token + expires_in.
        const hasRotation = !!tokens.refresh_token && !!tokens.expires_in

        await storeSlackTokens(userId, {
            accessToken: tokens.access_token,
            refreshToken: hasRotation ? tokens.refresh_token! : 'none',
            expiresAt: hasRotation
                ? Date.now() + tokens.expires_in! * 1000
                : Date.now() + 10 * 365 * 24 * 60 * 60 * 1000, // 10 years for non-rotating tokens
        })

        return NextResponse.redirect(`${baseUrl}?slack=connected`)
    } catch (err) {
        console.error('Slack OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=slack_server_error`)
    }
}
