'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    DatabaseIcon,
    Loader2Icon,
    CheckCircle2Icon,
    AlertCircleIcon,
    FileTextIcon,
    FileSpreadsheetIcon,
    PresentationIcon,
    ChevronDownIcon,
    ChevronRightIcon,
    ExternalLinkIcon,
    TagIcon,
    HardDriveIcon,
    CloudIcon,
    BuildingIcon,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import type { CrawlStatus } from '@/store/useAppStore'

// ─── Types ──────────────────────────────────────────────────

interface KBDocument {
    id: string
    fileId: string
    fileName: string
    filePath: string
    provider: string
    mimeType: string
    fileSize: number
    status: string
    chunkCount: number
    webUrl: string | null
    error: string | null
    summary: string
    category: string
    contentType: string
    keywords: string[]
    themes: string[]
}

interface DocumentsResponse {
    documents: KBDocument[]
    summary: { total: number; embedded: number; chunks: number }
}

// ─── Provider Display ───────────────────────────────────────

const providerLabel: Record<string, string> = {
    'google-drive': 'Google Drive',
    'onedrive': 'OneDrive',
    'sharepoint': 'SharePoint',
}

const providerIcon: Record<string, typeof HardDriveIcon> = {
    'google-drive': HardDriveIcon,
    'onedrive': CloudIcon,
    'sharepoint': BuildingIcon,
}

// ─── Helpers ────────────────────────────────────────────────

function getFileIcon(mimeType: string) {
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
        return FileSpreadsheetIcon
    }
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) {
        return PresentationIcon
    }
    return FileTextIcon
}

function formatFileSize(bytes: number): string {
    if (!bytes || bytes === 0) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const categoryColors: Record<string, string> = {
    proposal: 'bg-blue-100 text-blue-700',
    report: 'bg-purple-100 text-purple-700',
    manual: 'bg-green-100 text-green-700',
    spreadsheet: 'bg-emerald-100 text-emerald-700',
    presentation: 'bg-orange-100 text-orange-700',
    'technical-spec': 'bg-cyan-100 text-cyan-700',
    email: 'bg-yellow-100 text-yellow-700',
    memo: 'bg-amber-100 text-amber-700',
    policy: 'bg-red-100 text-red-700',
    general: 'bg-gray-100 text-gray-600',
}

const statusColors: Record<string, string> = {
    embedded: 'bg-emerald-500',
    parsed: 'bg-blue-500',
    skipped: 'bg-orange-400',
    failed: 'bg-red-500',
}

// ─── Document Card ──────────────────────────────────────────

function DocumentCard({ doc }: { doc: KBDocument }) {
    const [expanded, setExpanded] = useState(false)
    const FileIcon = getFileIcon(doc.mimeType)
    const ProviderIcon = providerIcon[doc.provider] || HardDriveIcon

    return (
        <div className="rounded-lg border border-gray-200 hover:border-gray-300 transition-colors">
            {/* Header row */}
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center gap-3 p-4 text-left cursor-pointer"
            >
                <FileIcon className="size-5 text-gray-400 shrink-0" />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-gray-900 truncate">{doc.fileName}</p>
                        <span className={`size-2 rounded-full shrink-0 ${statusColors[doc.status] || 'bg-gray-300'}`} />
                    </div>
                    <p className="text-xs text-gray-500 truncate">{doc.filePath}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    {doc.category && (
                        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${categoryColors[doc.category] || categoryColors.general}`}>
                            {doc.category}
                        </span>
                    )}
                    <span className="text-xs text-gray-400">{doc.chunkCount} chunks</span>
                    {expanded ? (
                        <ChevronDownIcon className="size-4 text-gray-400" />
                    ) : (
                        <ChevronRightIcon className="size-4 text-gray-400" />
                    )}
                </div>
            </button>

            {/* Expanded details */}
            {expanded && (
                <div className="border-t border-gray-100 px-4 pb-4 pt-3 space-y-3">
                    {/* Summary */}
                    {doc.summary && (
                        <p className="text-sm text-gray-600">{doc.summary}</p>
                    )}

                    {/* Meta row */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                            <ProviderIcon className="size-3.5" />
                            {providerLabel[doc.provider] || doc.provider}
                        </span>
                        <span>{formatFileSize(doc.fileSize)}</span>
                        <span>{doc.chunkCount} chunks</span>
                        {doc.contentType && <span>{doc.contentType}</span>}
                    </div>

                    {/* Keywords */}
                    {doc.keywords.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <TagIcon className="size-3.5 text-gray-400" />
                            {doc.keywords.map((kw) => (
                                <span
                                    key={kw}
                                    className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                                >
                                    {kw}
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Themes */}
                    {doc.themes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {doc.themes.map((theme) => (
                                <span
                                    key={theme}
                                    className="rounded-full bg-primary-blue/10 px-2 py-0.5 text-xs text-primary-blue"
                                >
                                    {theme}
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Error message */}
                    {doc.error && (
                        <p className="text-xs text-red-500">{doc.error}</p>
                    )}

                    {/* Link to source */}
                    {doc.webUrl && (
                        <a
                            href={doc.webUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary-blue hover:underline"
                        >
                            <ExternalLinkIcon className="size-3" />
                            Open in {providerLabel[doc.provider] || doc.provider}
                        </a>
                    )}
                </div>
            )}
        </div>
    )
}

// ─── Progress Section ───────────────────────────────────────

function CrawlProgress({ status }: { status: CrawlStatus }) {
    const { progress } = status

    const stepLabels: Record<string, string> = {
        crawling: 'Discovering files...',
        parsing: 'Parsing documents...',
        enriching: 'Extracting metadata...',
        embedding: 'Generating embeddings...',
    }

    const isRunning = ['pending', 'crawling', 'parsing', 'enriching', 'embedding'].includes(status.status)
    const isCompleted = status.status === 'completed'
    const isFailed = status.status === 'failed'

    let percent = 0
    if (progress.totalFiles > 0) {
        percent = Math.round((progress.embeddedFiles / progress.totalFiles) * 100)
    } else if (status.status === 'crawling') {
        percent = progress.discoveredFiles > 0 ? 15 : 5
    } else if (status.status === 'completed') {
        percent = 100
    }

    return (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center gap-3">
                {isRunning && <Loader2Icon className="size-5 text-primary-blue animate-spin" />}
                {isCompleted && <CheckCircle2Icon className="size-5 text-emerald-500" />}
                {isFailed && <AlertCircleIcon className="size-5 text-red-500" />}
                <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                        {isRunning && stepLabels[progress.currentStep]}
                        {isCompleted && 'Processing complete'}
                        {isFailed && 'Processing failed'}
                    </h3>
                    <p className="text-xs text-gray-500">
                        {status.providers.map(p => providerLabel[p] || p).join(', ')}
                    </p>
                </div>
            </div>

            <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>{percent}%</span>
                    {progress.totalFiles > 0 && (
                        <span>{progress.embeddedFiles} / {progress.totalFiles} files</span>
                    )}
                </div>
                <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-500 ${
                            isFailed ? 'bg-red-400' : isCompleted ? 'bg-emerald-500' : 'bg-primary-blue'
                        }`}
                        style={{ width: `${percent}%` }}
                    />
                </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3 text-center">
                <div>
                    <p className="text-lg font-bold text-gray-900">{progress.discoveredFiles}</p>
                    <p className="text-xs text-gray-500">Discovered</p>
                </div>
                <div>
                    <p className="text-lg font-bold text-gray-900">{progress.parsedFiles}</p>
                    <p className="text-xs text-gray-500">Parsed</p>
                </div>
                <div>
                    <p className="text-lg font-bold text-gray-900">{progress.embeddedFiles}</p>
                    <p className="text-xs text-gray-500">Embedded</p>
                </div>
                <div>
                    <p className="text-lg font-bold text-red-500">{progress.failedFiles}</p>
                    <p className="text-xs text-gray-500">Failed</p>
                </div>
            </div>

            {isFailed && status.error && (
                <p className="mt-3 text-sm text-red-600 bg-red-50 rounded-lg p-3">{status.error}</p>
            )}
        </div>
    )
}

// ─── Main Component ─────────────────────────────────────────

export default function KnowledgeBaseContent() {
    const {
        crawlJobId,
        crawlStatus,
        crawlLoaded,
        loadLatestCrawl,
        startCrawl,
        pollCrawlStatus,
        connections,
    } = useAppStore()

    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const [documents, setDocuments] = useState<KBDocument[]>([])
    const [docsSummary, setDocsSummary] = useState<{ total: number; embedded: number; chunks: number } | null>(null)
    const [docsLoading, setDocsLoading] = useState(false)

    // Load the latest crawl job from the database on mount
    useEffect(() => {
        if (!crawlLoaded) {
            loadLatestCrawl()
        }
    }, [crawlLoaded, loadLatestCrawl])

    // Poll for crawl status while a job is in progress
    useEffect(() => {
        if (!crawlJobId) return
        if (crawlStatus && (crawlStatus.status === 'completed' || crawlStatus.status === 'failed')) return

        pollCrawlStatus()
        pollRef.current = setInterval(pollCrawlStatus, 2000)

        return () => {
            if (pollRef.current) clearInterval(pollRef.current)
        }
    }, [crawlJobId, crawlStatus?.status, pollCrawlStatus])

    // Fetch documents when crawl is completed
    const fetchDocuments = useCallback(async () => {
        setDocsLoading(true)
        try {
            const res = await fetch('/api/knowledge-base/documents')
            if (!res.ok) return
            const data: DocumentsResponse = await res.json()
            setDocuments(data.documents)
            setDocsSummary(data.summary)
        } catch (err) {
            console.error('Failed to fetch documents:', err)
        } finally {
            setDocsLoading(false)
        }
    }, [])

    useEffect(() => {
        if (crawlStatus?.status === 'completed') {
            fetchDocuments()
        }
    }, [crawlStatus?.status, fetchDocuments])

    const isProcessing =
        crawlStatus &&
        ['pending', 'crawling', 'parsing', 'enriching', 'embedding'].includes(crawlStatus.status)

    const hasCompleted = crawlStatus?.status === 'completed'

    const storageProviders = ['google-drive', 'onedrive', 'sharepoint']
    const connectedProviders = storageProviders.filter(p => connections[p] === 'active')

    return (
        <div className="space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Knowledge Base</h1>
                <p className="text-sm text-gray-500">
                    Process your connected document sources for AI-powered search
                </p>
            </div>

            {/* Process button card */}
            <div className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="flex items-start justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Document Processing</h2>
                        <p className="text-sm text-gray-500">
                            {connectedProviders.length > 0
                                ? `${connectedProviders.length} storage provider${connectedProviders.length > 1 ? 's' : ''} connected: ${connectedProviders.map(p => providerLabel[p]).join(', ')}`
                                : 'No storage providers connected. Connect Google Drive, OneDrive, or SharePoint first.'}
                        </p>
                    </div>
                    <button
                        onClick={startCrawl}
                        disabled={isProcessing || connectedProviders.length === 0}
                        className="inline-flex items-center gap-2 rounded-lg bg-primary-blue px-4 py-2 text-sm font-medium text-white hover:bg-primary-blue/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isProcessing ? (
                            <>
                                <Loader2Icon className="size-4 animate-spin" />
                                Processing...
                            </>
                        ) : (
                            <>
                                <DatabaseIcon className="size-4" />
                                {hasCompleted ? 'Reprocess' : 'Process Knowledge Base'}
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Progress display */}
            {crawlStatus && <CrawlProgress status={crawlStatus} />}

            {/* Post-completion hint */}
            {hasCompleted && (
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-600">
                        Your knowledge base is ready! Head to the{' '}
                        <button
                            onClick={() => useAppStore.getState().setActivePage('tools')}
                            className="text-primary-blue hover:underline font-medium"
                        >
                            Tools
                        </button>{' '}
                        tab to ask questions about your documents.
                    </p>
                </div>
            )}

            {/* Indexed Documents */}
            {hasCompleted && (
                <div className="rounded-xl border border-gray-200 bg-white p-6">
                    <div className="flex items-start justify-between mb-4">
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">Indexed Documents</h2>
                            {docsSummary && (
                                <p className="text-sm text-gray-500">
                                    {docsSummary.total} documents · {docsSummary.embedded} embedded · {docsSummary.chunks.toLocaleString()} chunks
                                </p>
                            )}
                        </div>
                        {docsLoading && <Loader2Icon className="size-5 text-gray-400 animate-spin" />}
                    </div>

                    {documents.length > 0 ? (
                        <div className="space-y-2">
                            {documents.map((doc) => (
                                <DocumentCard key={doc.id} doc={doc} />
                            ))}
                        </div>
                    ) : docsLoading ? (
                        <div className="py-8 text-center text-sm text-gray-400">Loading documents...</div>
                    ) : (
                        <div className="py-8 text-center text-sm text-gray-400">No documents found.</div>
                    )}
                </div>
            )}
        </div>
    )
}
