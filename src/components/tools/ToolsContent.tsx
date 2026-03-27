'use client'

import { useEffect, useState } from 'react'
import {
    FileTextIcon,
    Loader2Icon,
    SearchIcon,
    SendIcon,
    HardDriveIcon,
    CloudIcon,
    BuildingIcon,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import type { QuerySource } from '@/store/useAppStore'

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

// ─── Confidence Badge ───────────────────────────────────────

function ConfidenceBadge({ confidence }: { confidence: number }) {
    const pct = Math.round(confidence * 100)
    let color = 'bg-red-100 text-red-700'
    if (pct >= 80) color = 'bg-emerald-100 text-emerald-700'
    else if (pct >= 60) color = 'bg-yellow-100 text-yellow-700'
    else if (pct >= 40) color = 'bg-orange-100 text-orange-700'

    return (
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>
            {pct}% confidence
        </span>
    )
}

// ─── Source Card ─────────────────────────────────────────────

function SourceCard({ source }: { source: QuerySource }) {
    const Icon = providerIcon[source.provider] || FileTextIcon
    return (
        <div className="rounded-lg border border-gray-200 p-3 hover:shadow-sm transition-shadow">
            <div className="flex items-start gap-2">
                <Icon className="mt-0.5 size-4 text-gray-400 shrink-0" />
                <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{source.file_name}</p>
                    <p className="text-xs text-gray-500 truncate">{source.file_path}</p>
                </div>
                <span className="ml-auto shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">
                    {Math.round(source.relevance_score * 100)}%
                </span>
            </div>
            {source.category && (
                <span className="mt-1.5 inline-block rounded-md bg-primary-blue/10 px-2 py-0.5 text-xs font-medium text-primary-blue">
                    {source.category}
                </span>
            )}
            <p className="mt-2 text-xs text-gray-500 line-clamp-2">{source.snippet}</p>
            {source.web_url && (
                <a
                    href={source.web_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs text-primary-blue hover:underline"
                >
                    Open in {providerLabel[source.provider] || source.provider}
                </a>
            )}
        </div>
    )
}

// ─── Main Component ─────────────────────────────────────────

export default function ToolsContent() {
    const {
        crawlStatus,
        crawlLoaded,
        queryResult,
        queryLoading,
        loadLatestCrawl,
        submitQuery,
        clearQueryResult,
    } = useAppStore()

    const [question, setQuestion] = useState('')

    // Ensure latest crawl is loaded so we know if KB is ready
    useEffect(() => {
        if (!crawlLoaded) {
            loadLatestCrawl()
        }
    }, [crawlLoaded, loadLatestCrawl])

    const hasKnowledgeBase = crawlStatus?.status === 'completed'

    const handleSubmitQuery = (e: React.FormEvent) => {
        e.preventDefault()
        if (!question.trim() || queryLoading) return
        submitQuery(question.trim())
    }

    return (
        <div className="space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Tools</h1>
                <p className="text-sm text-gray-500">AI-powered tools for your knowledge base</p>
            </div>

            {/* Query section */}
            <div className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="flex items-center gap-2 mb-4">
                    <SearchIcon className="size-5 text-gray-400" />
                    <h2 className="text-lg font-bold text-gray-900">Ask Your Knowledge Base</h2>
                </div>

                {!hasKnowledgeBase ? (
                    <div className="rounded-lg bg-gray-50 p-4 text-center">
                        <p className="text-sm text-gray-500">
                            Your knowledge base hasn&apos;t been processed yet. Go to the{' '}
                            <button
                                onClick={() => useAppStore.getState().setActivePage('knowledge-base')}
                                className="text-primary-blue hover:underline font-medium"
                            >
                                Knowledge Base
                            </button>{' '}
                            tab to process your documents first.
                        </p>
                    </div>
                ) : (
                    <>
                        <form onSubmit={handleSubmitQuery} className="flex gap-3">
                            <input
                                type="text"
                                value={question}
                                onChange={(e) => setQuestion(e.target.value)}
                                placeholder="Ask a question about your documents..."
                                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary-blue focus:outline-none focus:ring-1 focus:ring-primary-blue"
                            />
                            <button
                                type="submit"
                                disabled={!question.trim() || queryLoading}
                                className="inline-flex items-center gap-2 rounded-lg bg-primary-blue px-4 py-2 text-sm font-medium text-white hover:bg-primary-blue/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {queryLoading ? (
                                    <Loader2Icon className="size-4 animate-spin" />
                                ) : (
                                    <SendIcon className="size-4" />
                                )}
                                Ask
                            </button>
                        </form>

                        {/* Query result */}
                        {queryResult && (
                            <div className="mt-6 space-y-4">
                                {/* Answer */}
                                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-semibold text-gray-900">Answer</span>
                                        <ConfidenceBadge confidence={queryResult.confidence} />
                                    </div>
                                    <p className="text-sm text-gray-700 whitespace-pre-wrap">{queryResult.answer}</p>
                                </div>

                                {/* Sources */}
                                {queryResult.sources.length > 0 && (
                                    <div>
                                        <h3 className="text-sm font-semibold text-gray-900 mb-2">
                                            Sources ({queryResult.sources.length})
                                        </h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {queryResult.sources.map((source, i) => (
                                                <SourceCard key={`${source.provider}-${source.file_path}-${i}`} source={source} />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <button
                                    onClick={clearQueryResult}
                                    className="text-xs text-gray-400 hover:text-gray-600"
                                >
                                    Clear result
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
