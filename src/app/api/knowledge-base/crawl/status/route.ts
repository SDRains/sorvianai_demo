import { NextRequest, NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/session'

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://localhost:8000'

export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const jobId = request.nextUrl.searchParams.get('jobId')
    if (!jobId) {
        return NextResponse.json({ error: 'Missing jobId parameter' }, { status: 400 })
    }

    try {
        const resp = await fetch(`${RAG_SERVICE_URL}/crawl/${jobId}/status`)

        if (!resp.ok) {
            const error = await resp.json().catch(() => ({ detail: 'Unknown error' }))
            return NextResponse.json(
                { error: error.detail || 'Failed to get crawl status' },
                { status: resp.status },
            )
        }

        const data = await resp.json()
        return NextResponse.json(data)
    } catch (err) {
        console.error('Crawl status error:', err)
        return NextResponse.json({ error: 'RAG service unavailable' }, { status: 503 })
    }
}
