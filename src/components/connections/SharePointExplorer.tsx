'use client'

import { useState, useEffect, useCallback } from 'react'
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react'
import {
    FolderIcon,
    FileIcon,
    XIcon,
    Loader2Icon,
    ChevronRightIcon,
    ExternalLinkIcon,
    FileTextIcon,
    ImageIcon,
    SheetIcon,
    PresentationIcon,
    GlobeIcon,
    ArrowLeftIcon,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────

interface SharePointSite {
    id: string
    name: string
    displayName: string
    webUrl: string
}

interface SharePointFile {
    id: string
    name: string
    isFolder: boolean
    mimeType: string
    modifiedTime: string
    size?: number
    webUrl?: string
}

interface BreadcrumbItem {
    id: string
    name: string
}

interface Props {
    open: boolean
    onClose: () => void
}

// ─── Helpers ─────────────────────────────────────────────────

function formatFileSize(bytes?: number): string {
    if (bytes === undefined || bytes === null) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}

function getFileIcon(file: SharePointFile) {
    if (file.isFolder) return <FolderIcon className="size-5 text-blue-500" />
    const mime = file.mimeType.toLowerCase()
    if (mime.includes('spreadsheet') || mime.includes('excel') || mime.includes('csv')) return <SheetIcon className="size-5 text-emerald-600" />
    if (mime.includes('presentation') || mime.includes('powerpoint')) return <PresentationIcon className="size-5 text-amber-500" />
    if (mime.includes('document') || mime.includes('word') || mime.includes('text')) return <FileTextIcon className="size-5 text-primary-blue" />
    if (mime.startsWith('image/')) return <ImageIcon className="size-5 text-violet-500" />
    return <FileIcon className="size-5 text-gray-400" />
}

// ─── Component ───────────────────────────────────────────────

export default function SharePointExplorer({ open, onClose }: Props) {
    // Phase: 'sites' = list sites, 'files' = browse site's drive
    const [phase, setPhase] = useState<'sites' | 'files'>('sites')

    // Sites state
    const [sites, setSites] = useState<SharePointSite[]>([])
    const [loadingSites, setLoadingSites] = useState(false)

    // Files state
    const [selectedSite, setSelectedSite] = useState<SharePointSite | null>(null)
    const [files, setFiles] = useState<SharePointFile[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentFolder, setCurrentFolder] = useState('root')
    const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([])
    const [nextLink, setNextLink] = useState<string | undefined>()
    const [loadingMore, setLoadingMore] = useState(false)

    // ─── Fetch Sites ─────────────────────────────────────────

    const fetchSites = useCallback(async () => {
        setLoadingSites(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/sharepoint/files')
            if (!res.ok) throw new Error('Failed to load sites')
            const data = await res.json()
            setSites(data.sites || [])
        } catch {
            setError('Failed to load SharePoint sites.')
            setSites([])
        }
        setLoadingSites(false)
    }, [])

    // ─── Fetch Files ─────────────────────────────────────────

    const fetchFiles = useCallback(async (siteId: string, folderId: string, append = false, skipToken?: string) => {
        if (append) {
            setLoadingMore(true)
        } else {
            setLoading(true)
            setError(null)
        }

        try {
            const params = new URLSearchParams({ siteId, folderId })
            if (skipToken) params.set('skipToken', skipToken)

            const res = await fetch(`/api/connections/sharepoint/files?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load files')
            const data = await res.json()

            if (append) {
                setFiles((prev) => [...prev, ...(data.files || [])])
            } else {
                setFiles(data.files || [])
            }
            setNextLink(data.nextLink)
        } catch {
            setError('Failed to load files. Please try again.')
            if (!append) setFiles([])
        }

        setLoading(false)
        setLoadingMore(false)
    }, [])

    // Load sites when modal opens
    useEffect(() => {
        if (open && phase === 'sites') {
            fetchSites()
        }
    }, [open, phase, fetchSites])

    // Load files when folder changes
    useEffect(() => {
        if (open && phase === 'files' && selectedSite) {
            fetchFiles(selectedSite.id, currentFolder)
        }
    }, [open, phase, selectedSite, currentFolder, fetchFiles])

    // ─── Navigation ──────────────────────────────────────────

    function selectSite(site: SharePointSite) {
        setSelectedSite(site)
        setCurrentFolder('root')
        setBreadcrumbs([{ id: 'root', name: site.displayName }])
        setPhase('files')
    }

    function backToSites() {
        setPhase('sites')
        setSelectedSite(null)
        setFiles([])
        setCurrentFolder('root')
        setBreadcrumbs([])
        setNextLink(undefined)
    }

    function navigateToFolder(file: SharePointFile) {
        setCurrentFolder(file.id)
        setBreadcrumbs((prev) => [...prev, { id: file.id, name: file.name }])
    }

    function navigateToBreadcrumb(index: number) {
        const target = breadcrumbs[index]
        setCurrentFolder(target.id)
        setBreadcrumbs((prev) => prev.slice(0, index + 1))
    }

    function handleLoadMore() {
        if (nextLink && selectedSite) {
            fetchFiles(selectedSite.id, currentFolder, true, nextLink)
        }
    }

    function handleClose() {
        onClose()
        setTimeout(() => {
            setPhase('sites')
            setSelectedSite(null)
            setSites([])
            setFiles([])
            setCurrentFolder('root')
            setBreadcrumbs([])
            setNextLink(undefined)
            setError(null)
        }, 200)
    }

    // Separate folders and files
    const folders = files.filter((f) => f.isFolder)
    const fileItems = files.filter((f) => !f.isFolder)

    return (
        <Dialog open={open} onClose={handleClose} className="relative z-50">
            <DialogBackdrop
                transition
                className="fixed inset-0 bg-gray-900/50 transition-opacity duration-200 data-closed:opacity-0"
            />

            <div className="fixed inset-0 flex items-center justify-center p-4">
                <DialogPanel
                    transition
                    className="w-full max-w-4xl max-h-[80vh] flex flex-col rounded-2xl bg-white shadow-2xl transition-all duration-200 data-closed:scale-95 data-closed:opacity-0"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                        <div>
                            <div className="flex items-center gap-2">
                                {phase === 'files' && (
                                    <button
                                        onClick={backToSites}
                                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                                    >
                                        <ArrowLeftIcon className="size-4" />
                                    </button>
                                )}
                                <h2 className="text-lg font-bold text-gray-900">SharePoint</h2>
                            </div>
                            {phase === 'sites' ? (
                                <p className="mt-1 text-sm text-gray-500">Select a site to browse</p>
                            ) : (
                                <div className="mt-1 flex items-center gap-1 text-sm">
                                    {breadcrumbs.map((crumb, i) => (
                                        <span key={crumb.id} className="flex items-center gap-1">
                                            {i > 0 && <ChevronRightIcon className="size-3 text-gray-400" />}
                                            <button
                                                onClick={() => navigateToBreadcrumb(i)}
                                                className={`hover:underline cursor-pointer ${
                                                    i === breadcrumbs.length - 1
                                                        ? 'font-medium text-gray-900'
                                                        : 'text-gray-500'
                                                }`}
                                            >
                                                {crumb.name}
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                        <button
                            onClick={handleClose}
                            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                        >
                            <XIcon className="size-5" />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto px-6 py-4">
                        {/* ─── Sites Phase ──────────────────────────── */}
                        {phase === 'sites' && (
                            <>
                                {loadingSites ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                        <p className="mt-3 text-sm text-gray-500">Loading sites...</p>
                                    </div>
                                ) : error ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <p className="text-sm text-red-500">{error}</p>
                                        <button onClick={fetchSites} className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer">
                                            Try again
                                        </button>
                                    </div>
                                ) : sites.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <GlobeIcon className="size-12 text-gray-300" />
                                        <p className="mt-3 text-sm text-gray-500">No SharePoint sites found</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {sites.map((site) => (
                                            <button
                                                key={site.id}
                                                onClick={() => selectSite(site)}
                                                className="rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <GlobeIcon className="size-5 text-primary-blue shrink-0" />
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-gray-900 truncate">{site.displayName}</p>
                                                        <p className="text-xs text-gray-400 truncate">{site.webUrl}</p>
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {/* ─── Files Phase ──────────────────────────── */}
                        {phase === 'files' && (
                            <>
                                {loading ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                        <p className="mt-3 text-sm text-gray-500">Loading files...</p>
                                    </div>
                                ) : error ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <p className="text-sm text-red-500">{error}</p>
                                        <button
                                            onClick={() => selectedSite && fetchFiles(selectedSite.id, currentFolder)}
                                            className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer"
                                        >
                                            Try again
                                        </button>
                                    </div>
                                ) : files.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <FolderIcon className="size-12 text-gray-300" />
                                        <p className="mt-3 text-sm text-gray-500">This folder is empty</p>
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                                            <span className="col-span-6">Name</span>
                                            <span className="col-span-3">Modified</span>
                                            <span className="col-span-2">Size</span>
                                            <span className="col-span-1" />
                                        </div>

                                        {[...folders, ...fileItems].map((file) => (
                                            <div
                                                key={file.id}
                                                onClick={file.isFolder ? () => navigateToFolder(file) : undefined}
                                                className={`grid grid-cols-12 gap-4 items-center rounded-lg px-3 py-2.5 transition-colors ${
                                                    file.isFolder ? 'cursor-pointer hover:bg-blue-50' : 'hover:bg-gray-50'
                                                }`}
                                            >
                                                <div className="col-span-6 flex items-center gap-3 min-w-0">
                                                    {getFileIcon(file)}
                                                    <span className="text-sm text-gray-900 truncate">{file.name}</span>
                                                </div>
                                                <span className="col-span-3 text-xs text-gray-500">
                                                    {formatDate(file.modifiedTime)}
                                                </span>
                                                <span className="col-span-2 text-xs text-gray-500">
                                                    {file.isFolder ? '—' : formatFileSize(file.size)}
                                                </span>
                                                <div className="col-span-1 flex justify-end">
                                                    {!file.isFolder && file.webUrl && (
                                                        <a
                                                            href={file.webUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="rounded p-1 text-gray-400 hover:text-primary-blue hover:bg-blue-50 transition-colors"
                                                        >
                                                            <ExternalLinkIcon className="size-4" />
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {nextLink && (
                                            <div className="flex justify-center pt-4 pb-2">
                                                <button
                                                    onClick={handleLoadMore}
                                                    disabled={loadingMore}
                                                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    {loadingMore && <Loader2Icon className="size-4 animate-spin" />}
                                                    {loadingMore ? 'Loading...' : 'Load more'}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </DialogPanel>
            </div>
        </Dialog>
    )
}
