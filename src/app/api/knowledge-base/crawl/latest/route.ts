import { NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/session'
import dbConnect from '@/lib/db/mongoose'
import { CrawlJob } from '@/lib/db/models'

export async function GET() {
    const userId = await getSessionUserId()
    if (!userId) {
        return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    try {
        await dbConnect()

        // Find the most recent crawl job for this user
        const job = await CrawlJob.findOne({ userId })
            .sort({ createdAt: -1 })
            .lean()

        if (!job) {
            return NextResponse.json({ job: null })
        }

        return NextResponse.json({
            job: {
                id: job._id.toString(),
                status: job.status,
                providers: job.providers,
                progress: job.progress,
                error: job.error,
                startedAt: job.startedAt?.toISOString() ?? null,
                completedAt: job.completedAt?.toISOString() ?? null,
            },
        })
    } catch (err) {
        console.error('Latest crawl error:', err)
        return NextResponse.json({ error: 'Failed to fetch crawl status' }, { status: 500 })
    }
}
