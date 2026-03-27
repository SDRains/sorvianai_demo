import { NextRequest, NextResponse } from 'next/server'
import {
    getJiraTokens, listProjects, listIssues,
    listServiceDesks, listQueues, listRequests,
    listObjectSchemas, listObjectTypes, listObjects,
} from '@/lib/jira'
import { getSessionUserId } from '@/lib/session'

// GET: Multi-mode data endpoint for Jira, JSM Service Desk, and Insight/Assets
export async function GET(request: NextRequest) {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const tokens = await getJiraTokens(userId)
    if (!tokens) {
        return NextResponse.json({ error: 'Jira not connected' }, { status: 401 })
    }

    const mode = request.nextUrl.searchParams.get('mode')
    const projectKey = request.nextUrl.searchParams.get('projectKey')
    const startAt = parseInt(request.nextUrl.searchParams.get('startAt') || '0', 10)

    try {
        // ─── Original Jira modes (backward-compatible) ───
        if (!mode) {
            if (!projectKey) {
                const projects = await listProjects(userId)
                return NextResponse.json({ projects })
            }
            const result = await listIssues(userId, projectKey, startAt)
            return NextResponse.json(result)
        }

        // ─── Service Desk modes ───
        if (mode === 'servicedesks') {
            const serviceDesks = await listServiceDesks(userId)
            return NextResponse.json({ serviceDesks })
        }

        if (mode === 'queues') {
            const serviceDeskId = request.nextUrl.searchParams.get('serviceDeskId')
            if (!serviceDeskId) return NextResponse.json({ error: 'serviceDeskId required' }, { status: 400 })
            const queues = await listQueues(userId, serviceDeskId)
            return NextResponse.json({ queues })
        }

        if (mode === 'requests') {
            const serviceDeskId = request.nextUrl.searchParams.get('serviceDeskId')
            const queueId = request.nextUrl.searchParams.get('queueId')
            if (!serviceDeskId || !queueId) return NextResponse.json({ error: 'serviceDeskId and queueId required' }, { status: 400 })
            const result = await listRequests(userId, serviceDeskId, queueId, startAt)
            return NextResponse.json(result)
        }

        // ─── Insight / Assets modes ───
        if (mode === 'schemas') {
            const schemas = await listObjectSchemas(userId)
            return NextResponse.json({ schemas })
        }

        if (mode === 'objecttypes') {
            const schemaId = request.nextUrl.searchParams.get('schemaId')
            if (!schemaId) return NextResponse.json({ error: 'schemaId required' }, { status: 400 })
            const objectTypes = await listObjectTypes(userId, schemaId)
            return NextResponse.json({ objectTypes })
        }

        if (mode === 'objects') {
            const objectTypeId = request.nextUrl.searchParams.get('objectTypeId')
            if (!objectTypeId) return NextResponse.json({ error: 'objectTypeId required' }, { status: 400 })
            const page = parseInt(request.nextUrl.searchParams.get('page') || '1', 10)
            const result = await listObjects(userId, objectTypeId, page)
            return NextResponse.json(result)
        }

        return NextResponse.json({ error: 'Unknown mode' }, { status: 400 })
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error('Jira data error:', message, err)
        return NextResponse.json({ error: 'Failed to load Jira data', details: message }, { status: 500 })
    }
}
