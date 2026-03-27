import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

export async function GET() {
    // Generate random state for CSRF protection
    const state = crypto.randomUUID()

    // Store state in a short-lived cookie (different name from login OAuth)
    const cookieStore = await cookies()
    cookieStore.set('gdrive_oauth_state', state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 10, // 10 minutes
        sameSite: 'lax',
        path: '/',
    })

    const redirectUri = `${process.env.NEXT_PUBLIC_BASE_URL}/api/connections/google-drive/callback`

    const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'https://www.googleapis.com/auth/drive.readonly',
        state,
        access_type: 'offline',
        prompt: 'consent',
    })

    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`

    return NextResponse.redirect(googleAuthUrl)
}
