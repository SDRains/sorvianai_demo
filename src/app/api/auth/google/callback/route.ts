import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createSession } from '@/lib/session'

interface GoogleTokenResponse {
    access_token: string
    id_token: string
    token_type: string
    expires_in: number
    refresh_token?: string
    scope: string
}

interface GoogleUserInfo {
    sub: string
    email: string
    name: string
    picture: string
    email_verified: boolean
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL!

    // Handle Google error responses
    if (error) {
        console.error('Google OAuth error:', error)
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
        const redirectUri = `${baseUrl}/api/auth/google/callback`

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
            console.error('Token exchange failed:', errorBody)
            return NextResponse.redirect(`${baseUrl}?error=token_exchange`)
        }

        const tokens: GoogleTokenResponse = await tokenResponse.json()

        // Fetch user profile from Google
        const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        })

        if (!userInfoResponse.ok) {
            console.error('User info fetch failed:', userInfoResponse.status)
            return NextResponse.redirect(`${baseUrl}?error=userinfo_failed`)
        }

        const userInfo: GoogleUserInfo = await userInfoResponse.json()

        // Create session (upsert user + create session doc + set cookie)
        await createSession({
            email: userInfo.email,
            name: userInfo.name,
            picture: userInfo.picture,
            provider: 'google',
            providerId: userInfo.sub,
        })

        // Redirect to dashboard
        return NextResponse.redirect(baseUrl)
    } catch (err) {
        console.error('OAuth callback error:', err)
        return NextResponse.redirect(`${baseUrl}?error=server_error`)
    }
}
