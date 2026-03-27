'use client'

import { MonitorIcon, UploadIcon } from 'lucide-react'

// ─── Data ────────────────────────────────────────────────────

type KBSource = {
    name: string
    platform: string
    docs: number
    chunks: number
    lastSync: string
    status: 'active' | 'syncing' | 'stale'
}

const kbSources: KBSource[] = [
    { name: 'Customer Support Handbook', platform: 'Internal Wiki', docs: 48, chunks: 1842, lastSync: '2 hours ago', status: 'active' },
    { name: 'Product Documentation', platform: 'Confluence', docs: 124, chunks: 5621, lastSync: '30 min ago', status: 'active' },
    { name: 'Returns & Refund Policies', platform: 'SharePoint', docs: 16, chunks: 482, lastSync: '1 day ago', status: 'active' },
    { name: 'Store Operations Manual', platform: 'Notion', docs: 72, chunks: 3104, lastSync: 'Syncing...', status: 'syncing' },
    { name: 'Employee Benefits Guide', platform: 'PDF Upload', docs: 23, chunks: 876, lastSync: '3 days ago', status: 'stale' },
    { name: 'Vendor Compliance Standards', platform: 'Google Drive', docs: 31, chunks: 1205, lastSync: '5 hours ago', status: 'active' },
]

const statusDot: Record<KBSource['status'], string> = {
    active: 'bg-emerald-500',
    syncing: 'bg-amber-400',
    stale: 'bg-orange-500',
}

// ─── Component ───────────────────────────────────────────────

export default function KnowledgeBaseContent() {
    const totalChunks = kbSources.reduce((sum, s) => sum + s.chunks, 0).toLocaleString()

    return (
        <div className="space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Knowledge Bases</h1>
                <p className="text-sm text-gray-500">Manage document sources powering your AI responses</p>
            </div>

            {/* Card */}
            <div className="rounded-xl border border-gray-200 bg-white p-6">
                {/* Card header */}
                <div className="flex items-start justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Knowledge Bases</h2>
                        <p className="text-sm text-gray-500">
                            {kbSources.length} sources · {totalChunks} embedded chunks
                        </p>
                    </div>
                    <button className="inline-flex items-center gap-2 rounded-lg bg-primary-blue px-4 py-2 text-sm font-medium text-white hover:bg-primary-blue/90 transition-colors cursor-pointer">
                        <UploadIcon className="size-4" />
                        Add Source
                    </button>
                </div>

                {/* Source cards grid */}
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {kbSources.map((source) => (
                        <div
                            key={source.name}
                            className="rounded-xl border border-gray-200 p-4 hover:shadow-sm transition-shadow"
                        >
                            {/* Name + status dot */}
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-2">
                                    <MonitorIcon className="size-4 text-gray-400" />
                                    <span className="text-sm font-semibold text-gray-900">{source.name}</span>
                                </div>
                                <span className={`mt-1 size-2.5 rounded-full ${statusDot[source.status]}`} />
                            </div>

                            {/* Platform + docs */}
                            <div className="mt-3 flex items-center gap-2">
                                <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                                    {source.platform}
                                </span>
                                <span className="text-xs text-gray-500">{source.docs} docs</span>
                            </div>

                            {/* Chunks + last sync */}
                            <div className="mt-3 flex items-center justify-between text-xs text-gray-400">
                                <span>{source.chunks.toLocaleString()} chunks</span>
                                <span className={source.status === 'stale' ? 'text-orange-500' : ''}>
                                    {source.lastSync}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}
