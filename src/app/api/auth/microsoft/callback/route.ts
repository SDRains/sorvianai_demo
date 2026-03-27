import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createSession } from '@/lib/session'

interface MicrosoftTokenResponse {
    access_token: string
    id_token: string
    token_type: string
    expires_in: number
    refresh_token?: string
    scope: string
}

interface MicrosoftUserInfo {
    id: string
    displayName: string
    mail: string | null
    userPrincipalName: string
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
        console.error('Microsoft OAuth error:', error, errorDescription)
        return NextResponse.redirect(`${baseUrl}?error=oauth_error`)
    }

    // Validate required params
    if (!code || !state) {
        return NextResponse.redirect(`${baseUrl}?error=missing_params`)
    }

    // Validate CSRF state
    const cookieStore = await cookies()
    const storedState = cookieStore.get('oauth_state')?.value

    if (!storedState || storedState !== state) {
        return NextResponse.redirect(`${baseUrl}?error=invalid_state`)
    }

    // Clean up state cookie
    cookieStore.delete('oauth_state')

    try {
        // Exchange code for tokens
        const redirectUri = `${baseUrl}/api/auth/microsoft/callback`

        const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: process.env.MICROSOFT_CLIENT_ID!,
                client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
            }),
        })

        if (!tokenResponse.ok) {
            const errorBody = await tokenResponse.text()
            console.error('Microsoft token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=token_exchange`)
        }

        const tokens: MicrosoftTokenResponse = await tokenResponse.json()

        // Fetch user profile from Microsoft Graph
        const userInfoResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        })

        if (!userInfoResponse.ok) {
            console.error('Microsoft user info fetch failed:', userInfoResponse.status)
            return NextResponse.redirect(`${baseUrl}?error=userinfo_failed`)
        }

        const userInfo: MicrosoftUserInfo = await userInfoResponse.json()

        // Create session (upsert user + create session doc + set cookie)
        await createSession({
            email: userInfo.mail || userInfo.userPrincipalName,
            name: userInfo.displayName,
            picture: '',
            provider: 'microsoft',
            providerId: userInfo.id,
        })

        // Redirect to dashboard
        return NextResponse.redirect(baseUrl)
    } catch (err) {
        console.error('Microsoft OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=server_error`)
    }
}
