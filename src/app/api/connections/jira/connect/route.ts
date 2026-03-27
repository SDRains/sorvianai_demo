import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { JIRA_SCOPES } from '@/lib/jira'

export async function GET() {
    const state = crypto.randomUUID()

    const cookieStore = await cookies()
    cookieStore.set('jira_oauth_state', state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 10,
        sameSite: 'lax',
        path: '/',
    })

    const redirectUri = `${process.env.NEXT_PUBLIC_BASE_URL}/api/connections/jira/callback`

    const params = new URLSearchParams({
        audience: 'api.atlassian.com',
        client_id: process.env.JIRA_CLIENT_ID!,
        scope: JIRA_SCOPES,
        redirect_uri: redirectUri,
        state,
        response_type: 'code',
        prompt: 'consent',
    })

    const atlassianAuthUrl = `https://auth.atlassian.com/authorize?${params.toString()}`

    return NextResponse.redirect(atlassianAuthUrl)
}
