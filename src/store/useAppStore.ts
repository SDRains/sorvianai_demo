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
