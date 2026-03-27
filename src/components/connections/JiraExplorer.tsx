'use client'

import { useState, useEffect, useCallback } from 'react'
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react'
import {
    XIcon,
    Loader2Icon,
    ArrowLeftIcon,
    ExternalLinkIcon,
    TicketIcon,
    FolderKanbanIcon,
    CircleDotIcon,
    UserIcon,
    HeadphonesIcon,
    InboxIcon,
    DatabaseIcon,
    BoxIcon,
    LayersIcon,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────

type ExplorerTab = 'projects' | 'servicedesk' | 'assets'

interface JiraProject {
    id: string
    key: string
    name: string
    avatarUrl: string
    lead: string
    projectTypeKey: string
}

interface JiraIssue {
    id: string
    key: string
    summary: string
    status: string
    statusCategory: string
    priority: string
    assignee: string | null
    webUrl: string
}

interface JsmServiceDesk {
    id: string
    projectId: string
    projectName: string
    projectKey: string
}

interface JsmQueue {
    id: string
    name: string
    issueCount: number
}

interface JsmRequest {
    issueId: string
    issueKey: string
    summary: string
    status: string
    reporter: string | null
    createdDate: string
    webUrl: string
}

interface InsightObjectSchema {
    id: number
    name: string
    objectSchemaKey: string
    description: string
    objectCount: number
}

interface InsightObjectType {
    id: number
    name: string
    description: string
    objectCount: number
    iconUrl: string
}

interface InsightObject {
    id: number
    label: string
    objectKey: string
    objectTypeName: string
    created: string
    updated: string
    attributes: { name: string; value: string }[]
}

interface Props {
    open: boolean
    onClose: () => void
}

// ─── Helpers ─────────────────────────────────────────────────

function statusBadgeColor(statusCategory: string): string {
    switch (statusCategory) {
        case 'done':
            return 'bg-emerald-100 text-emerald-700'
        case 'indeterminate':
            return 'bg-blue-100 text-blue-700'
        case 'new':
            return 'bg-gray-100 text-gray-600'
        default:
            return 'bg-gray-100 text-gray-600'
    }
}

function priorityColor(priority: string): string {
    switch (priority.toLowerCase()) {
        case 'highest':
        case 'critical':
            return 'text-red-600'
        case 'high':
            return 'text-orange-500'
        case 'medium':
            return 'text-amber-500'
        case 'low':
            return 'text-blue-500'
        case 'lowest':
            return 'text-gray-400'
        default:
            return 'text-gray-500'
    }
}

function formatDate(iso: string): string {
    if (!iso) return '—'
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}

const TAB_LABELS: Record<ExplorerTab, string> = {
    projects: 'Projects',
    servicedesk: 'Service Desk',
    assets: 'Assets',
}

// ─── Loading / Error / Empty helpers ────────────────────────

function LoadingState({ message }: { message: string }) {
    return (
        <div className="flex flex-col items-center justify-center py-16">
            <Loader2Icon className="size-8 text-primary-blue animate-spin" />
            <p className="mt-3 text-sm text-gray-500">{message}</p>
        </div>
    )
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="flex flex-col items-center justify-center py-16">
            <p className="text-sm text-red-500">{message}</p>
            <button onClick={onRetry} className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer">
                Try again
            </button>
        </div>
    )
}

function EmptyState({ icon: Icon, message }: { icon: React.ComponentType<{ className?: string }>; message: string }) {
    return (
        <div className="flex flex-col items-center justify-center py-16">
            <Icon className="size-12 text-gray-300" />
            <p className="mt-3 text-sm text-gray-500">{message}</p>
        </div>
    )
}

function LoadMoreButton({ onClick, loading, current, total }: { onClick: () => void; loading: boolean; current: number; total: number }) {
    return (
        <div className="flex justify-center pt-4 pb-2">
            <button
                onClick={onClick}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
            >
                {loading && <Loader2Icon className="size-4 animate-spin" />}
                {loading ? 'Loading...' : `Load more (${current} of ${total})`}
            </button>
        </div>
    )
}

// ─── Component ───────────────────────────────────────────────

export default function JiraExplorer({ open, onClose }: Props) {
    // ─── Tab state ────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState<ExplorerTab>('projects')

    // ─── Shared error ─────────────────────────────────────────
    const [error, setError] = useState<string | null>(null)

    // ─── Projects tab state ───────────────────────────────────
    const [projectsPhase, setProjectsPhase] = useState<'projects' | 'issues'>('projects')
    const [projects, setProjects] = useState<JiraProject[]>([])
    const [loadingProjects, setLoadingProjects] = useState(false)
    const [selectedProject, setSelectedProject] = useState<JiraProject | null>(null)
    const [issues, setIssues] = useState<JiraIssue[]>([])
    const [loadingIssues, setLoadingIssues] = useState(false)
    const [issuesTotal, setIssuesTotal] = useState(0)
    const [loadingMoreIssues, setLoadingMoreIssues] = useState(false)

    // ─── Service Desk tab state ───────────────────────────────
    const [sdPhase, setSdPhase] = useState<'servicedesks' | 'queues' | 'requests'>('servicedesks')
    const [serviceDesks, setServiceDesks] = useState<JsmServiceDesk[]>([])
    const [loadingServiceDesks, setLoadingServiceDesks] = useState(false)
    const [selectedServiceDesk, setSelectedServiceDesk] = useState<JsmServiceDesk | null>(null)
    const [queues, setQueues] = useState<JsmQueue[]>([])
    const [loadingQueues, setLoadingQueues] = useState(false)
    const [selectedQueue, setSelectedQueue] = useState<JsmQueue | null>(null)
    const [requests, setRequests] = useState<JsmRequest[]>([])
    const [loadingRequests, setLoadingRequests] = useState(false)
    const [requestsIsLastPage, setRequestsIsLastPage] = useState(true)
    const [loadingMoreRequests, setLoadingMoreRequests] = useState(false)

    // ─── Assets tab state ─────────────────────────────────────
    const [assetsPhase, setAssetsPhase] = useState<'schemas' | 'objecttypes' | 'objects'>('schemas')
    const [schemas, setSchemas] = useState<InsightObjectSchema[]>([])
    const [loadingSchemas, setLoadingSchemas] = useState(false)
    const [selectedSchema, setSelectedSchema] = useState<InsightObjectSchema | null>(null)
    const [objectTypes, setObjectTypes] = useState<InsightObjectType[]>([])
    const [loadingObjectTypes, setLoadingObjectTypes] = useState(false)
    const [selectedObjectType, setSelectedObjectType] = useState<InsightObjectType | null>(null)
    const [objects, setObjects] = useState<InsightObject[]>([])
    const [loadingObjects, setLoadingObjects] = useState(false)
    const [objectsTotal, setObjectsTotal] = useState(0)
    const [objectsPage, setObjectsPage] = useState(1)
    const [objectsPageSize, setObjectsPageSize] = useState(25)
    const [loadingMoreObjects, setLoadingMoreObjects] = useState(false)

    // ═══════════════════════════════════════════════════════════
    // FETCH FUNCTIONS
    // ═══════════════════════════════════════════════════════════

    // ─── Projects ─────────────────────────────────────────────

    const fetchProjects = useCallback(async () => {
        setLoadingProjects(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/jira/data')
            if (!res.ok) throw new Error('Failed to load projects')
            const data = await res.json()
            setProjects(data.projects || [])
        } catch {
            setError('Failed to load Jira projects.')
            setProjects([])
        }
        setLoadingProjects(false)
    }, [])

    const fetchIssues = useCallback(async (projectKey: string, startAt = 0, append = false) => {
        if (append) {
            setLoadingMoreIssues(true)
        } else {
            setLoadingIssues(true)
            setError(null)
        }
        try {
            const params = new URLSearchParams({ projectKey, startAt: String(startAt) })
            const res = await fetch(`/api/connections/jira/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load issues')
            const data = await res.json()
            if (append) {
                setIssues((prev) => [...prev, ...(data.issues || [])])
            } else {
                setIssues(data.issues || [])
            }
            setIssuesTotal(data.total || 0)
        } catch {
            setError('Failed to load issues. Please try again.')
            if (!append) setIssues([])
        }
        setLoadingIssues(false)
        setLoadingMoreIssues(false)
    }, [])

    // ─── Service Desk ─────────────────────────────────────────

    const fetchServiceDesks = useCallback(async () => {
        setLoadingServiceDesks(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/jira/data?mode=servicedesks')
            if (!res.ok) {
                if (res.status === 500) {
                    const data = await res.json().catch(() => ({}))
                    if (data.details?.includes('403') || data.details?.includes('404')) {
                        setError('Service Desk is not available on your Jira plan.')
                        setServiceDesks([])
                        setLoadingServiceDesks(false)
                        return
                    }
                }
                throw new Error('Failed to load service desks')
            }
            const data = await res.json()
            setServiceDesks(data.serviceDesks || [])
        } catch {
            setError('Failed to load service desks.')
            setServiceDesks([])
        }
        setLoadingServiceDesks(false)
    }, [])

    const fetchQueues = useCallback(async (serviceDeskId: string) => {
        setLoadingQueues(true)
        setError(null)
        try {
            const params = new URLSearchParams({ mode: 'queues', serviceDeskId })
            const res = await fetch(`/api/connections/jira/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load queues')
            const data = await res.json()
            setQueues(data.queues || [])
        } catch {
            setError('Failed to load queues.')
            setQueues([])
        }
        setLoadingQueues(false)
    }, [])

    const fetchRequests = useCallback(async (serviceDeskId: string, queueId: string, startAt = 0, append = false) => {
        if (append) {
            setLoadingMoreRequests(true)
        } else {
            setLoadingRequests(true)
            setError(null)
        }
        try {
            const params = new URLSearchParams({ mode: 'requests', serviceDeskId, queueId, startAt: String(startAt) })
            const res = await fetch(`/api/connections/jira/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load requests')
            const data = await res.json()
            if (append) {
                setRequests((prev) => [...prev, ...(data.requests || [])])
            } else {
                setRequests(data.requests || [])
            }
            setRequestsIsLastPage(data.isLastPage ?? true)
        } catch {
            setError('Failed to load requests.')
            if (!append) setRequests([])
        }
        setLoadingRequests(false)
        setLoadingMoreRequests(false)
    }, [])

    // ─── Assets ───────────────────────────────────────────────

    const fetchSchemas = useCallback(async () => {
        setLoadingSchemas(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/jira/data?mode=schemas')
            if (!res.ok) {
                if (res.status === 500) {
                    const data = await res.json().catch(() => ({}))
                    if (data.details?.includes('403') || data.details?.includes('404')) {
                        setError('Assets/Insight is not available on your Jira plan.')
                        setSchemas([])
                        setLoadingSchemas(false)
                        return
                    }
                }
                throw new Error('Failed to load schemas')
            }
            const data = await res.json()
            setSchemas(data.schemas || [])
        } catch {
            setError('Failed to load object schemas.')
            setSchemas([])
        }
        setLoadingSchemas(false)
    }, [])

    const fetchObjectTypes = useCallback(async (schemaId: string) => {
        setLoadingObjectTypes(true)
        setError(null)
        try {
            const params = new URLSearchParams({ mode: 'objecttypes', schemaId })
            const res = await fetch(`/api/connections/jira/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load object types')
            const data = await res.json()
            setObjectTypes(data.objectTypes || [])
        } catch {
            setError('Failed to load object types.')
            setObjectTypes([])
        }
        setLoadingObjectTypes(false)
    }, [])

    const fetchObjects = useCallback(async (objectTypeId: string, page = 1, append = false) => {
        if (append) {
            setLoadingMoreObjects(true)
        } else {
            setLoadingObjects(true)
            setError(null)
        }
        try {
            const params = new URLSearchParams({ mode: 'objects', objectTypeId, page: String(page) })
            const res = await fetch(`/api/connections/jira/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load objects')
            const data = await res.json()
            if (append) {
                setObjects((prev) => [...prev, ...(data.objects || [])])
            } else {
                setObjects(data.objects || [])
            }
            setObjectsTotal(data.total || 0)
            setObjectsPage(data.page || page)
            setObjectsPageSize(data.pageSize || 25)
        } catch {
            setError('Failed to load objects.')
            if (!append) setObjects([])
        }
        setLoadingObjects(false)
        setLoadingMoreObjects(false)
    }, [])

    // ═══════════════════════════════════════════════════════════
    // EFFECTS
    // ═══════════════════════════════════════════════════════════

    // Projects tab
    useEffect(() => {
        if (open && activeTab === 'projects' && projectsPhase === 'projects') fetchProjects()
    }, [open, activeTab, projectsPhase, fetchProjects])

    useEffect(() => {
        if (open && activeTab === 'projects' && projectsPhase === 'issues' && selectedProject) {
            fetchIssues(selectedProject.key)
        }
    }, [open, activeTab, projectsPhase, selectedProject, fetchIssues])

    // Service Desk tab
    useEffect(() => {
        if (open && activeTab === 'servicedesk' && sdPhase === 'servicedesks') fetchServiceDesks()
    }, [open, activeTab, sdPhase, fetchServiceDesks])

    useEffect(() => {
        if (open && activeTab === 'servicedesk' && sdPhase === 'queues' && selectedServiceDesk) {
            fetchQueues(selectedServiceDesk.id)
        }
    }, [open, activeTab, sdPhase, selectedServiceDesk, fetchQueues])

    useEffect(() => {
        if (open && activeTab === 'servicedesk' && sdPhase === 'requests' && selectedServiceDesk && selectedQueue) {
            fetchRequests(selectedServiceDesk.id, selectedQueue.id)
        }
    }, [open, activeTab, sdPhase, selectedServiceDesk, selectedQueue, fetchRequests])

    // Assets tab
    useEffect(() => {
        if (open && activeTab === 'assets' && assetsPhase === 'schemas') fetchSchemas()
    }, [open, activeTab, assetsPhase, fetchSchemas])

    useEffect(() => {
        if (open && activeTab === 'assets' && assetsPhase === 'objecttypes' && selectedSchema) {
            fetchObjectTypes(String(selectedSchema.id))
        }
    }, [open, activeTab, assetsPhase, selectedSchema, fetchObjectTypes])

    useEffect(() => {
        if (open && activeTab === 'assets' && assetsPhase === 'objects' && selectedObjectType) {
            fetchObjects(String(selectedObjectType.id))
        }
    }, [open, activeTab, assetsPhase, selectedObjectType, fetchObjects])

    // ═══════════════════════════════════════════════════════════
    // NAVIGATION
    // ═══════════════════════════════════════════════════════════

    // Projects
    function selectProject(project: JiraProject) {
        setSelectedProject(project)
        setProjectsPhase('issues')
        setError(null)
    }
    function backToProjects() {
        setProjectsPhase('projects')
        setSelectedProject(null)
        setIssues([])
        setIssuesTotal(0)
        setError(null)
    }

    // Service Desk
    function selectServiceDesk(sd: JsmServiceDesk) {
        setSelectedServiceDesk(sd)
        setSdPhase('queues')
        setError(null)
    }
    function selectQueue(q: JsmQueue) {
        setSelectedQueue(q)
        setSdPhase('requests')
        setError(null)
    }
    function sdBackToServiceDesks() {
        setSdPhase('servicedesks')
        setSelectedServiceDesk(null)
        setQueues([])
        setSelectedQueue(null)
        setRequests([])
        setError(null)
    }
    function sdBackToQueues() {
        setSdPhase('queues')
        setSelectedQueue(null)
        setRequests([])
        setRequestsIsLastPage(true)
        setError(null)
    }

    // Assets
    function selectSchema(s: InsightObjectSchema) {
        setSelectedSchema(s)
        setAssetsPhase('objecttypes')
        setError(null)
    }
    function selectObjectType(ot: InsightObjectType) {
        setSelectedObjectType(ot)
        setAssetsPhase('objects')
        setError(null)
    }
    function assetsBackToSchemas() {
        setAssetsPhase('schemas')
        setSelectedSchema(null)
        setObjectTypes([])
        setSelectedObjectType(null)
        setObjects([])
        setError(null)
    }
    function assetsBackToObjectTypes() {
        setAssetsPhase('objecttypes')
        setSelectedObjectType(null)
        setObjects([])
        setObjectsTotal(0)
        setObjectsPage(1)
        setError(null)
    }

    // Back button logic
    const showBackButton =
        (activeTab === 'projects' && projectsPhase === 'issues') ||
        (activeTab === 'servicedesk' && sdPhase !== 'servicedesks') ||
        (activeTab === 'assets' && assetsPhase !== 'schemas')

    function handleBack() {
        if (activeTab === 'projects') backToProjects()
        else if (activeTab === 'servicedesk') {
            if (sdPhase === 'requests') sdBackToQueues()
            else sdBackToServiceDesks()
        } else if (activeTab === 'assets') {
            if (assetsPhase === 'objects') assetsBackToObjectTypes()
            else assetsBackToSchemas()
        }
    }

    // Tab switching clears the error but preserves tab state
    function switchTab(tab: ExplorerTab) {
        setActiveTab(tab)
        setError(null)
    }

    function handleClose() {
        onClose()
        setTimeout(() => {
            setActiveTab('projects')
            setError(null)
            // Projects
            setProjectsPhase('projects')
            setProjects([])
            setSelectedProject(null)
            setIssues([])
            setIssuesTotal(0)
            // Service Desk
            setSdPhase('servicedesks')
            setServiceDesks([])
            setSelectedServiceDesk(null)
            setQueues([])
            setSelectedQueue(null)
            setRequests([])
            setRequestsIsLastPage(true)
            // Assets
            setAssetsPhase('schemas')
            setSchemas([])
            setSelectedSchema(null)
            setObjectTypes([])
            setSelectedObjectType(null)
            setObjects([])
            setObjectsTotal(0)
            setObjectsPage(1)
        }, 200)
    }

    // ═══════════════════════════════════════════════════════════
    // HEADER
    // ═══════════════════════════════════════════════════════════

    let headerSubtitle = ''
    if (activeTab === 'projects') {
        if (projectsPhase === 'projects') headerSubtitle = 'Select a project to browse issues'
        else if (selectedProject) headerSubtitle = `${selectedProject.name} (${selectedProject.key}) \u00B7 ${issuesTotal} issue${issuesTotal !== 1 ? 's' : ''}`
    } else if (activeTab === 'servicedesk') {
        if (sdPhase === 'servicedesks') headerSubtitle = 'Select a service desk'
        else if (sdPhase === 'queues' && selectedServiceDesk) headerSubtitle = `${selectedServiceDesk.projectName} \u00B7 Queues`
        else if (sdPhase === 'requests' && selectedQueue) headerSubtitle = `${selectedServiceDesk?.projectName} \u00B7 ${selectedQueue.name}`
    } else if (activeTab === 'assets') {
        if (assetsPhase === 'schemas') headerSubtitle = 'Select an object schema'
        else if (assetsPhase === 'objecttypes' && selectedSchema) headerSubtitle = `${selectedSchema.name} \u00B7 Object Types`
        else if (assetsPhase === 'objects' && selectedObjectType) headerSubtitle = `${selectedSchema?.name} \u00B7 ${selectedObjectType.name} \u00B7 ${objectsTotal} object${objectsTotal !== 1 ? 's' : ''}`
    }

    // ═══════════════════════════════════════════════════════════
    // RENDER
    // ═══════════════════════════════════════════════════════════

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
                                {showBackButton && (
                                    <button
                                        onClick={handleBack}
                                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                                    >
                                        <ArrowLeftIcon className="size-4" />
                                    </button>
                                )}
                                <h2 className="text-lg font-bold text-gray-900">Jira</h2>
                            </div>
                            <p className="mt-1 text-sm text-gray-500">{headerSubtitle}</p>
                        </div>
                        <button
                            onClick={handleClose}
                            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                        >
                            <XIcon className="size-5" />
                        </button>
                    </div>

                    {/* Tab bar */}
                    <div className="flex border-b border-gray-200 px-6">
                        {(['projects', 'servicedesk', 'assets'] as const).map((tab) => (
                            <button
                                key={tab}
                                onClick={() => switchTab(tab)}
                                className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                                    activeTab === tab
                                        ? 'border-primary-blue text-primary-blue'
                                        : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                {TAB_LABELS[tab]}
                            </button>
                        ))}
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto px-6 py-4">

                        {/* ═══ PROJECTS TAB ═══════════════════════════ */}
                        {activeTab === 'projects' && (
                            <>
                                {/* Projects Phase */}
                                {projectsPhase === 'projects' && (
                                    <>
                                        {loadingProjects ? (
                                            <LoadingState message="Loading projects..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={fetchProjects} />
                                        ) : projects.length === 0 ? (
                                            <EmptyState icon={FolderKanbanIcon} message="No Jira projects found" />
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                                {projects.map((project) => (
                                                    <button
                                                        key={project.id}
                                                        onClick={() => selectProject(project)}
                                                        className="rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            {project.avatarUrl ? (
                                                                <img src={project.avatarUrl} alt="" className="size-8 rounded" />
                                                            ) : (
                                                                <FolderKanbanIcon className="size-8 text-primary-blue" />
                                                            )}
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-semibold text-gray-900 truncate">{project.name}</p>
                                                                <p className="text-xs text-gray-400">{project.key}</p>
                                                            </div>
                                                        </div>
                                                        {project.lead && (
                                                            <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
                                                                <UserIcon className="size-3" />
                                                                <span>{project.lead}</span>
                                                            </div>
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Issues Phase */}
                                {projectsPhase === 'issues' && (
                                    <>
                                        {loadingIssues ? (
                                            <LoadingState message="Loading issues..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={() => selectedProject && fetchIssues(selectedProject.key)} />
                                        ) : issues.length === 0 ? (
                                            <EmptyState icon={TicketIcon} message="No issues found in this project" />
                                        ) : (
                                            <div className="space-y-1">
                                                <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                                                    <span className="col-span-2">Key</span>
                                                    <span className="col-span-4">Summary</span>
                                                    <span className="col-span-2">Status</span>
                                                    <span className="col-span-2">Priority</span>
                                                    <span className="col-span-1">Assignee</span>
                                                    <span className="col-span-1" />
                                                </div>
                                                {issues.map((issue) => (
                                                    <div key={issue.id} className="grid grid-cols-12 gap-4 items-center rounded-lg px-3 py-2.5 transition-colors hover:bg-gray-50">
                                                        <div className="col-span-2 flex items-center gap-2 min-w-0">
                                                            <CircleDotIcon className={`size-4 shrink-0 ${priorityColor(issue.priority)}`} />
                                                            <span className="text-sm font-medium text-primary-blue truncate">{issue.key}</span>
                                                        </div>
                                                        <span className="col-span-4 text-sm text-gray-900 truncate">{issue.summary}</span>
                                                        <div className="col-span-2">
                                                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeColor(issue.statusCategory)}`}>
                                                                {issue.status}
                                                            </span>
                                                        </div>
                                                        <span className={`col-span-2 text-xs font-medium ${priorityColor(issue.priority)}`}>{issue.priority}</span>
                                                        <span className="col-span-1 text-xs text-gray-500 truncate">{issue.assignee || '—'}</span>
                                                        <div className="col-span-1 flex justify-end">
                                                            <a href={issue.webUrl} target="_blank" rel="noopener noreferrer" className="rounded p-1 text-gray-400 hover:text-primary-blue hover:bg-blue-50 transition-colors">
                                                                <ExternalLinkIcon className="size-4" />
                                                            </a>
                                                        </div>
                                                    </div>
                                                ))}
                                                {issues.length < issuesTotal && (
                                                    <LoadMoreButton
                                                        onClick={() => selectedProject && fetchIssues(selectedProject.key, issues.length, true)}
                                                        loading={loadingMoreIssues}
                                                        current={issues.length}
                                                        total={issuesTotal}
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}

                        {/* ═══ SERVICE DESK TAB ══════════════════════ */}
                        {activeTab === 'servicedesk' && (
                            <>
                                {/* Service Desks Phase */}
                                {sdPhase === 'servicedesks' && (
                                    <>
                                        {loadingServiceDesks ? (
                                            <LoadingState message="Loading service desks..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={fetchServiceDesks} />
                                        ) : serviceDesks.length === 0 ? (
                                            <EmptyState icon={HeadphonesIcon} message="No service desks found" />
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                                {serviceDesks.map((sd) => (
                                                    <button
                                                        key={sd.id}
                                                        onClick={() => selectServiceDesk(sd)}
                                                        className="rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <HeadphonesIcon className="size-8 text-primary-blue shrink-0" />
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-semibold text-gray-900 truncate">{sd.projectName}</p>
                                                                <p className="text-xs text-gray-400">{sd.projectKey}</p>
                                                            </div>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Queues Phase */}
                                {sdPhase === 'queues' && (
                                    <>
                                        {loadingQueues ? (
                                            <LoadingState message="Loading queues..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={() => selectedServiceDesk && fetchQueues(selectedServiceDesk.id)} />
                                        ) : queues.length === 0 ? (
                                            <EmptyState icon={InboxIcon} message="No queues found" />
                                        ) : (
                                            <div className="space-y-2">
                                                {queues.map((q) => (
                                                    <button
                                                        key={q.id}
                                                        onClick={() => selectQueue(q)}
                                                        className="w-full rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-3">
                                                                <InboxIcon className="size-5 text-primary-blue shrink-0" />
                                                                <span className="text-sm font-semibold text-gray-900">{q.name}</span>
                                                            </div>
                                                            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                                                                {q.issueCount} issue{q.issueCount !== 1 ? 's' : ''}
                                                            </span>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Requests Phase */}
                                {sdPhase === 'requests' && (
                                    <>
                                        {loadingRequests ? (
                                            <LoadingState message="Loading requests..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={() => selectedServiceDesk && selectedQueue && fetchRequests(selectedServiceDesk.id, selectedQueue.id)} />
                                        ) : requests.length === 0 ? (
                                            <EmptyState icon={TicketIcon} message="No requests in this queue" />
                                        ) : (
                                            <div className="space-y-1">
                                                <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                                                    <span className="col-span-2">Key</span>
                                                    <span className="col-span-4">Summary</span>
                                                    <span className="col-span-2">Status</span>
                                                    <span className="col-span-2">Reporter</span>
                                                    <span className="col-span-1">Created</span>
                                                    <span className="col-span-1" />
                                                </div>
                                                {requests.map((req) => (
                                                    <div key={req.issueId} className="grid grid-cols-12 gap-4 items-center rounded-lg px-3 py-2.5 transition-colors hover:bg-gray-50">
                                                        <span className="col-span-2 text-sm font-medium text-primary-blue truncate">{req.issueKey}</span>
                                                        <span className="col-span-4 text-sm text-gray-900 truncate">{req.summary}</span>
                                                        <div className="col-span-2">
                                                            <span className="inline-flex items-center rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-xs font-medium">
                                                                {req.status}
                                                            </span>
                                                        </div>
                                                        <span className="col-span-2 text-xs text-gray-500 truncate">{req.reporter || '—'}</span>
                                                        <span className="col-span-1 text-xs text-gray-500">{formatDate(req.createdDate)}</span>
                                                        <div className="col-span-1 flex justify-end">
                                                            {req.webUrl && (
                                                                <a href={req.webUrl} target="_blank" rel="noopener noreferrer" className="rounded p-1 text-gray-400 hover:text-primary-blue hover:bg-blue-50 transition-colors">
                                                                    <ExternalLinkIcon className="size-4" />
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                                {!requestsIsLastPage && (
                                                    <LoadMoreButton
                                                        onClick={() => selectedServiceDesk && selectedQueue && fetchRequests(selectedServiceDesk.id, selectedQueue.id, requests.length, true)}
                                                        loading={loadingMoreRequests}
                                                        current={requests.length}
                                                        total={requests.length + 25}
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}

                        {/* ═══ ASSETS TAB ════════════════════════════ */}
                        {activeTab === 'assets' && (
                            <>
                                {/* Schemas Phase */}
                                {assetsPhase === 'schemas' && (
                                    <>
                                        {loadingSchemas ? (
                                            <LoadingState message="Loading object schemas..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={fetchSchemas} />
                                        ) : schemas.length === 0 ? (
                                            <EmptyState icon={DatabaseIcon} message="No object schemas found" />
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                                {schemas.map((schema) => (
                                                    <button
                                                        key={schema.id}
                                                        onClick={() => selectSchema(schema)}
                                                        className="rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <LayersIcon className="size-8 text-primary-blue shrink-0" />
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-semibold text-gray-900 truncate">{schema.name}</p>
                                                                <p className="text-xs text-gray-400">{schema.objectSchemaKey}</p>
                                                            </div>
                                                        </div>
                                                        {schema.description && (
                                                            <p className="mt-2 text-xs text-gray-500 line-clamp-2">{schema.description}</p>
                                                        )}
                                                        <div className="mt-3">
                                                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                                                                {schema.objectCount} object{schema.objectCount !== 1 ? 's' : ''}
                                                            </span>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Object Types Phase */}
                                {assetsPhase === 'objecttypes' && (
                                    <>
                                        {loadingObjectTypes ? (
                                            <LoadingState message="Loading object types..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={() => selectedSchema && fetchObjectTypes(String(selectedSchema.id))} />
                                        ) : objectTypes.length === 0 ? (
                                            <EmptyState icon={BoxIcon} message="No object types found" />
                                        ) : (
                                            <div className="space-y-2">
                                                {objectTypes.map((ot) => (
                                                    <button
                                                        key={ot.id}
                                                        onClick={() => selectObjectType(ot)}
                                                        className="w-full rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-3">
                                                                {ot.iconUrl ? (
                                                                    <img src={ot.iconUrl} alt="" className="size-6 rounded" />
                                                                ) : (
                                                                    <BoxIcon className="size-5 text-primary-blue shrink-0" />
                                                                )}
                                                                <div>
                                                                    <span className="text-sm font-semibold text-gray-900">{ot.name}</span>
                                                                    {ot.description && (
                                                                        <p className="text-xs text-gray-500 mt-0.5">{ot.description}</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                                                                {ot.objectCount}
                                                            </span>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Objects Phase */}
                                {assetsPhase === 'objects' && (
                                    <>
                                        {loadingObjects ? (
                                            <LoadingState message="Loading objects..." />
                                        ) : error ? (
                                            <ErrorState message={error} onRetry={() => selectedObjectType && fetchObjects(String(selectedObjectType.id))} />
                                        ) : objects.length === 0 ? (
                                            <EmptyState icon={DatabaseIcon} message="No objects found" />
                                        ) : (
                                            <div className="space-y-1">
                                                <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 border-b border-gray-100">
                                                    <span className="col-span-2">Key</span>
                                                    <span className="col-span-4">Label</span>
                                                    <span className="col-span-2">Type</span>
                                                    <span className="col-span-2">Created</span>
                                                    <span className="col-span-2">Updated</span>
                                                </div>
                                                {objects.map((obj) => (
                                                    <div key={obj.id} className="grid grid-cols-12 gap-4 items-center rounded-lg px-3 py-2.5 transition-colors hover:bg-gray-50 group">
                                                        <span className="col-span-2 text-sm font-medium text-primary-blue truncate">{obj.objectKey}</span>
                                                        <div className="col-span-4 min-w-0">
                                                            <span className="text-sm text-gray-900 truncate block">{obj.label}</span>
                                                            {obj.attributes.length > 0 && (
                                                                <div className="hidden group-hover:flex flex-wrap gap-1 mt-1">
                                                                    {obj.attributes.map((attr, i) => (
                                                                        <span key={i} className="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600">
                                                                            <span className="font-medium">{attr.name}:</span>&nbsp;{attr.value}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <span className="col-span-2 text-xs text-gray-500 truncate">{obj.objectTypeName}</span>
                                                        <span className="col-span-2 text-xs text-gray-500">{formatDate(obj.created)}</span>
                                                        <span className="col-span-2 text-xs text-gray-500">{formatDate(obj.updated)}</span>
                                                    </div>
                                                ))}
                                                {objects.length < objectsTotal && (
                                                    <LoadMoreButton
                                                        onClick={() => selectedObjectType && fetchObjects(String(selectedObjectType.id), objectsPage + 1, true)}
                                                        loading={loadingMoreObjects}
                                                        current={objects.length}
                                                        total={objectsTotal}
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </DialogPanel>
            </div>
        </Dialog>
    )
}
