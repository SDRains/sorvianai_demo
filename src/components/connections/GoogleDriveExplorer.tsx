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
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────

interface DriveFile {
    id: string
    name: string
    mimeType: string
    modifiedTime: string
    size?: string
    webViewLink?: string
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

const FOLDER_MIME = 'application/vnd.google-apps.folder'

function formatFileSize(bytes?: string): string {
    if (!bytes) return '—'
    const n = parseInt(bytes, 10)
    if (n < 1024) return `${n} B`
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
    return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}

function getFileIcon(mimeType: string) {
    if (mimeType === FOLDER_MIME) return <FolderIcon className="size-5 text-blue-500" />
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return <SheetIcon className="size-5 text-emerald-600" />
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return <PresentationIcon className="size-5 text-amber-500" />
    if (mimeType.includes('document') || mimeType.includes('word') || mimeType.includes('text')) return <FileTextIcon className="size-5 text-primary-blue" />
    if (mimeType.startsWith('image/')) return <ImageIcon className="size-5 text-violet-500" />
    return <FileIcon className="size-5 text-gray-400" />
}

// ─── Component ───────────────────────────────────────────────

export default function GoogleDriveExplorer({ open, onClose }: Props) {
    const [files, setFiles] = useState<DriveFile[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentFolder, setCurrentFolder] = useState('root')
    const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
        { id: 'root', name: 'My Drive' },
    ])
    const [nextPageToken, setNextPageToken] = useState<string | undefined>()
    const [loadingMore, setLoadingMore] = useState(false)

    const fetchFiles = useCallback(async (folderId: string, append = false, pageToken?: string) => {
        if (append) {
            setLoadingMore(true)
        } else {
            setLoading(true)
            setError(null)
        }

        try {
            const params = new URLSearchParams({ folderId })
            if (pageToken) params.set('pageToken', pageToken)

            const res = await fetch(`/api/connections/google-drive/files?${params.toString()}`)

            if (!res.ok) {
                throw new Error('Failed to load files')
            }

            const data = await res.json()

            if (append) {
                setFiles((prev) => [...prev, ...(data.files || [])])
            } else {
                setFiles(data.files || [])
            }
            setNextPageToken(data.nextPageToken)
        } catch {
            setError('Failed to load files. Please try again.')
            if (!append) setFiles([])
        }

        setLoading(false)
        setLoadingMore(false)
    }, [])

    // Fetch files when folder changes or modal opens
    useEffect(() => {
        if (open) {
            fetchFiles(currentFolder)
        }
    }, [currentFolder, open, fetchFiles])

    // Reset state when closing
    function handleClose() {
        onClose()
        // Reset after animation
        setTimeout(() => {
            setCurrentFolder('root')
            setBreadcrumbs([{ id: 'root', name: 'My Drive' }])
            setFiles([])
            setNextPageToken(undefined)
            setError(null)
        }, 200)
    }

    function navigateToFolder(file: DriveFile) {
        setCurrentFolder(file.id)
        setBreadcrumbs((prev) => [...prev, { id: file.id, name: file.name }])
    }

    function navigateToBreadcrumb(index: number) {
        const target = breadcrumbs[index]
        setCurrentFolder(target.id)
        setBreadcrumbs((prev) => prev.slice(0, index + 1))
    }

    function handleLoadMore() {
        if (nextPageToken) {
            fetchFiles(currentFolder, true, nextPageToken)
        }
    }

    // Separate folders and files for display
    const folders = files.filter((f) => f.mimeType === FOLDER_MIME)
    const fileItems = files.filter((f) => f.mimeType !== FOLDER_MIME)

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
                            <h2 className="text-lg font-bold text-gray-900">Google Drive</h2>
                            {/* Breadcrumbs */}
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
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-16">
                                <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                <p className="mt-3 text-sm text-gray-500">Loading files...</p>
                            </div>
                        ) : error ? (
                            <div className="flex flex-col items-center justify-center py-16">
                                <p className="text-sm text-red-500">{error}</p>
                                <button
                                    onClick={() => fetchFiles(currentFolder)}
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
                                {/* Table header */}
                                <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                                    <span className="col-span-6">Name</span>
                                    <span className="col-span-3">Modified</span>
                                    <span className="col-span-2">Size</span>
                                    <span className="col-span-1" />
                                </div>

                                {/* Folders first, then files */}
                                {[...folders, ...fileItems].map((file) => {
                                    const isFolder = file.mimeType === FOLDER_MIME

                                    return (
                                        <div
                                            key={file.id}
                                            onClick={isFolder ? () => navigateToFolder(file) : undefined}
                                            className={`grid grid-cols-12 gap-4 items-center rounded-lg px-3 py-2.5 transition-colors ${
                                                isFolder
                                                    ? 'cursor-pointer hover:bg-blue-50'
                                                    : 'hover:bg-gray-50'
                                            }`}
                                        >
                                            {/* Name */}
                                            <div className="col-span-6 flex items-center gap-3 min-w-0">
                                                {getFileIcon(file.mimeType)}
                                                <span className="text-sm text-gray-900 truncate">{file.name}</span>
                                            </div>

                                            {/* Modified */}
                                            <span className="col-span-3 text-xs text-gray-500">
                                                {formatDate(file.modifiedTime)}
                                            </span>

                                            {/* Size */}
                                            <span className="col-span-2 text-xs text-gray-500">
                                                {isFolder ? '—' : formatFileSize(file.size)}
                                            </span>

                                            {/* Open link */}
                                            <div className="col-span-1 flex justify-end">
                                                {!isFolder && file.webViewLink && (
                                                    <a
                                                        href={file.webViewLink}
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
                                    )
                                })}

                                {/* Load more */}
                                {nextPageToken && (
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
                    </div>
                </DialogPanel>
            </div>
        </Dialog>
    )
}
