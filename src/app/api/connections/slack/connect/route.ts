import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { SLACK_SCOPES } from '@/lib/slack'

export async function GET() {
    const state = crypto.randomUUID()

    const cookieStore = await cookies()
    cookieStore.set('slack_oauth_state', state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 10,
        sameSite: 'lax',
        path: '/',
    })

    const redirectUri = `${process.env.NEXT_PUBLIC_BASE_URL}/api/connections/slack/callback`

    const params = new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID!,
        redirect_uri: redirectUri,
        scope: SLACK_SCOPES,
        state,
    })

    const slackAuthUrl = `https://slack.com/oauth/v2/authorize?${params.toString()}`

    return NextResponse.redirect(slackAuthUrl)
}
