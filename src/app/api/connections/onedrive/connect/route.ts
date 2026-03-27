import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

export async function GET() {
    // Generate random state for CSRF protection
    const state = crypto.randomUUID()

    const cookieStore = await cookies()
    cookieStore.set('onedrive_oauth_state', state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 10, // 10 minutes
        sameSite: 'lax',
        path: '/',
    })

    const redirectUri = `${process.env.NEXT_PUBLIC_BASE_URL}/api/connections/onedrive/callback`

    const params = new URLSearchParams({
        client_id: process.env.MICROSOFT_CLIENT_ID!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'Files.Read offline_access',
        state,
        response_mode: 'query',
    })

    const microsoftAuthUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`

    return NextResponse.redirect(microsoftAuthUrl)
}
