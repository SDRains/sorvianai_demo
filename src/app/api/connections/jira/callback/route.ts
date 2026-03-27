import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { storeJiraTokens, getCloudId } from '@/lib/jira'
import { getSessionUserId } from '@/lib/session'

interface AtlassianTokenResponse {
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
        console.error('Jira OAuth error:', error, errorDescription)
        return NextResponse.redirect(`${baseUrl}?error=jira_oauth_error`)
    }

    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=jira_missing_params`)
    }

    const cookieStore = await cookies()
    const storedState = cookieStore.get('jira_oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=jira_invalid_state`)
    }

    cookieStore.delete('jira_oauth_state')

    try {
        const redirectUri = `${baseUrl}/api/connections/jira/callback`

        const tokenResponse = await fetch('https://auth.atlassian.com/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                grant_type: 'authorization_code',
                client_id: process.env.JIRA_CLIENT_ID!,
                client_secret: process.env.JIRA_CLIENT_SECRET!,
                code,
                redirect_uri: redirectUri,
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('Jira token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=jira_token_exchange`)
        }

        const tokens: AtlassianTokenResponse = await tokenResponse.json()

        if (!tokens.refresh_token) {
            return NextResponse.redirect(`${baseUrl}?error=jira_no_refresh_token`)
        }

        const userId = await getSessionUserId()
        if (!userId) {
            return NextResponse.redirect(`${baseUrl}?error=jira_not_logged_in`)
        }

        // Get the cloudId for the user's Jira site
        const cloudId = await getCloudId(tokens.access_token)

        await storeJiraTokens(
            userId,
            {
                accessToken: tokens.access_token,
                refreshToken: tokens.refresh_token,
                expiresAt: Date.now() + tokens.expires_in * 1000,
            },
            cloudId,
        )

        return NextResponse.redirect(`${baseUrl}?jira=connected`)
    } catch (err) {
        console.error('Jira OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=jira_server_error`)
    }
}
