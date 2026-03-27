import { NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/session'

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://localhost:8000'

export async function GET() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    try {
        const resp = await fetch(`${RAG_SERVICE_URL}/documents?user_id=${userId}`)

        if (!resp.ok) {
            const error = await resp.json().catch(() => ({ detail: 'Unknown error' }))
            return NextResponse.json(
                { error: error.detail || 'Failed to fetch documents' },
                { status: resp.status },
            )
        }

        const data = await resp.json()
        return NextResponse.json(data)
    } catch (err) {
        console.error('Documents fetch error:', err)
        return NextResponse.json({ error: 'RAG service unavailable' }, { status: 503 })
    }
}
