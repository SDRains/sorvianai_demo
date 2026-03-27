import { create } from 'zustand'

export type Page =
    | 'dashboard'
    | 'knowledge-base'
    | 'connections'
    | 'tools'
    | 'security'
    | 'team'
    | 'settings'

export interface User {
    userId: string
    email: string
    name: string
    picture: string
}

export type ConnectionStatus = 'active' | 'pending' | 'disconnected'

export interface CrawlProgress {
    totalFiles: number
    discoveredFiles: number
    parsedFiles: number
    embeddedFiles: number
    failedFiles: number
    currentStep: 'crawling' | 'parsing' | 'enriching' | 'embedding'
}

export interface CrawlStatus {
    id: string
    status: 'pending' | 'crawling' | 'parsing' | 'enriching' | 'embedding' | 'completed' | 'failed'
    providers: string[]
    progress: CrawlProgress
    error: string | null
    startedAt: string | null
    completedAt: string | null
}

export interface QuerySource {
    file_name: string
    file_path: string
    provider: string
    web_url: string | null
    relevance_score: number
    snippet: string
    category?: string | null
    document_summary?: string | null
}

export interface QueryResult {
    answer: string
    confidence: number
    sources: QuerySource[]
}

interface AppState {
    // Auth
    user: User | null
    setUser: (user: User) => void
    logout: () => Promise<void>

    // Navigation
    activePage: Page
    setActivePage: (page: Page) => void

    // Connections
    connections: Record<string, ConnectionStatus>
    setConnectionStatus: (service: string, status: ConnectionStatus) => void
    checkDriveConnection: () => Promise<void>
    checkOneDriveConnection: () => Promise<void>
    checkSharePointConnection: () => Promise<void>
    checkTeamsConnection: () => Promise<void>
    checkJiraConnection: () => Promise<void>
    checkSlackConnection: () => Promise<void>

    // Knowledge Base
    crawlJobId: string | null
    crawlStatus: CrawlStatus | null
    crawlLoaded: boolean
    queryResult: QueryResult | null
    queryLoading: boolean
    loadLatestCrawl: () => Promise<void>
    startCrawl: () => Promise<void>
    pollCrawlStatus: () => Promise<void>
    submitQuery: (question: string) => Promise<void>
    clearQueryResult: () => void

    // Explorers
    driveExplorerOpen: boolean
    setDriveExplorerOpen: (open: boolean) => void
    oneDriveExplorerOpen: boolean
    setOneDriveExplorerOpen: (open: boolean) => void
    sharePointExplorerOpen: boolean
    setSharePointExplorerOpen: (open: boolean) => void
    teamsExplorerOpen: boolean
    setTeamsExplorerOpen: (open: boolean) => void
    jiraExplorerOpen: boolean
    setJiraExplorerOpen: (open: boolean) => void
    slackExplorerOpen: boolean
    setSlackExplorerOpen: (open: boolean) => void
}

export const useAppStore = create<AppState>((set) => ({
    user: null,
    setUser: (user) => set({ user }),
    logout: async () => {
        await fetch('/api/auth/logout', { method: 'POST' })
        set({ user: null, activePage: 'dashboard' })
        window.location.href = '/'
    },

    activePage: 'dashboard',
    setActivePage: (page) => set({ activePage: page }),

    // Connections
    connections: {},
    setConnectionStatus: (service, status) =>
        set((state) => ({
            connections: { ...state.connections, [service]: status },
        })),
    checkDriveConnection: async () => {
        try {
            const res = await fetch('/api/connections/google-drive/files?folderId=root')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'google-drive': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'google-drive': 'disconnected',
                },
            }))
        }
    },

    checkOneDriveConnection: async () => {
        try {
            const res = await fetch('/api/connections/onedrive/files?folderId=root')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'onedrive': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'onedrive': 'disconnected',
                },
            }))
        }
    },

    checkSharePointConnection: async () => {
        try {
            const res = await fetch('/api/connections/sharepoint/files')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'sharepoint': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'sharepoint': 'disconnected',
                },
            }))
        }
    },

    checkTeamsConnection: async () => {
        try {
            const res = await fetch('/api/connections/teams/data')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'teams': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'teams': 'disconnected',
                },
            }))
        }
    },

    checkJiraConnection: async () => {
        try {
            const res = await fetch('/api/connections/jira/data')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'jira': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'jira': 'disconnected',
                },
            }))
        }
    },

    checkSlackConnection: async () => {
        try {
            const res = await fetch('/api/connections/slack/data')
            set((state) => ({
                connections: {
                    ...state.connections,
                    'slack': res.ok ? 'active' : 'disconnected',
                },
            }))
        } catch {
            set((state) => ({
                connections: {
                    ...state.connections,
                    'slack': 'disconnected',
                },
            }))
        }
    },

    // Knowledge Base
    crawlJobId: null,
    crawlStatus: null,
    crawlLoaded: false,
    queryResult: null,
    queryLoading: false,
    loadLatestCrawl: async () => {
        try {
            const res = await fetch('/api/knowledge-base/crawl/latest')
            if (!res.ok) return
            const data = await res.json()
            if (data.job) {
                set({
                    crawlJobId: data.job.id,
                    crawlStatus: data.job as CrawlStatus,
                    crawlLoaded: true,
                })
            } else {
                set({ crawlLoaded: true })
            }
        } catch (err) {
            console.error('Load latest crawl error:', err)
            set({ crawlLoaded: true })
        }
    },
    startCrawl: async () => {
        try {
            const res = await fetch('/api/knowledge-base/crawl/start', { method: 'POST' })
            if (!res.ok) throw new Error('Failed to start crawl')
            const data = await res.json()
            set({ crawlJobId: data.job_id, crawlStatus: null })
        } catch (err) {
            console.error('Start crawl error:', err)
        }
    },
    pollCrawlStatus: async () => {
        const jobId = useAppStore.getState().crawlJobId
        if (!jobId) return
        try {
            const res = await fetch(`/api/knowledge-base/crawl/status?jobId=${jobId}`)
            if (!res.ok) return
            const data: CrawlStatus = await res.json()
            set({ crawlStatus: data })
        } catch (err) {
            console.error('Poll crawl status error:', err)
        }
    },
    submitQuery: async (question: string) => {
        set({ queryLoading: true, queryResult: null })
        try {
            const res = await fetch('/api/knowledge-base/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question }),
            })
            if (!res.ok) throw new Error('Query failed')
            const data: QueryResult = await res.json()
            set({ queryResult: data })
        } catch (err) {
            console.error('Query error:', err)
            set({
                queryResult: {
                    answer: 'An error occurred while processing your question. Please try again.',
                    confidence: 0,
                    sources: [],
                },
            })
        } finally {
            set({ queryLoading: false })
        }
    },
    clearQueryResult: () => set({ queryResult: null }),

    // Explorers
    driveExplorerOpen: false,
    setDriveExplorerOpen: (open) => set({ driveExplorerOpen: open }),
    oneDriveExplorerOpen: false,
    setOneDriveExplorerOpen: (open) => set({ oneDriveExplorerOpen: open }),
    sharePointExplorerOpen: false,
    setSharePointExplorerOpen: (open) => set({ sharePointExplorerOpen: open }),
    teamsExplorerOpen: false,
    setTeamsExplorerOpen: (open) => set({ teamsExplorerOpen: open }),
    jiraExplorerOpen: false,
    setJiraExplorerOpen: (open) => set({ jiraExplorerOpen: open }),
    slackExplorerOpen: false,
    setSlackExplorerOpen: (open) => set({ slackExplorerOpen: open }),
}))
