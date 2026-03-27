import { NextRequest, NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/session'

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || 'http://localhost:8000'

export async function POST(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    try {
        const body = await request.json()
        const question = body.question

        if (!question || typeof question !== 'string') {
            return NextResponse.json({ error: 'Missing question' }, { status: 400 })
        }

        const resp = await fetch(`${RAG_SERVICE_URL}/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: userId, question }),
        })

        if (!resp.ok) {
            const error = await resp.json().catch(() => ({ detail: 'Unknown error' }))
            return NextResponse.json(
                { error: error.detail || 'Query failed' },
                { status: resp.status },
            )
        }

        const data = await resp.json()
        return NextResponse.json(data)
    } catch (err) {
        console.error('Query error:', err)
        return NextResponse.json({ error: 'RAG service unavailable' }, { status: 503 })
    }
}
