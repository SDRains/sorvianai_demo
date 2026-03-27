'use client'

import { useEffect } from 'react'
import { LinkIcon } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import GoogleDriveExplorer from '@/components/connections/GoogleDriveExplorer'
import OneDriveExplorer from '@/components/connections/OneDriveExplorer'
import SharePointExplorer from '@/components/connections/SharePointExplorer'
import TeamsExplorer from '@/components/connections/TeamsExplorer'
import JiraExplorer from '@/components/connections/JiraExplorer'
import SlackExplorer from '@/components/connections/SlackExplorer'
import Image from "next/image";

// ─── Types ───────────────────────────────────────────────────

type ConnectionKey = 'google-drive' | 'onedrive' | 'sharepoint' | 'teams' | 'jira' | 'slack'

type ConnectionDef = {
    key: ConnectionKey
    name: string
    category: string
    connectUrl: string
    disconnectUrl: string
    logoUrl: string
}

const connectionDefs: ConnectionDef[] = [
    { key: 'google-drive', name: 'Google Drive', category: 'Storage', connectUrl: '/api/connections/google-drive/connect', disconnectUrl: '/api/connections/google-drive/disconnect', logoUrl: '/connection_logos/google_drive.png' },
    { key: 'onedrive', name: 'OneDrive', category: 'Storage', connectUrl: '/api/connections/onedrive/connect', disconnectUrl: '/api/connections/onedrive/disconnect', logoUrl: '/connection_logos/onedrive.png' },
    { key: 'sharepoint', name: 'SharePoint', category: 'Collaboration', connectUrl: '/api/connections/sharepoint/connect', disconnectUrl: '/api/connections/sharepoint/disconnect', logoUrl: '/connection_logos/sharepoint.png' },
    { key: 'teams', name: 'Microsoft Teams', category: 'Communication', connectUrl: '/api/connections/teams/connect', disconnectUrl: '/api/connections/teams/disconnect', logoUrl: '/connection_logos/teams.png' },
    { key: 'jira', name: 'Jira', category: 'Project Management', connectUrl: '/api/connections/jira/connect', disconnectUrl: '/api/connections/jira/disconnect', logoUrl: '/connection_logos/jira.png' },
    { key: 'slack', name: 'Slack', category: 'Communication', connectUrl: '/api/connections/slack/connect', disconnectUrl: '/api/connections/slack/disconnect', logoUrl: '/connection_logos/slack.png' },
]

const statusDot: Record<string, string> = {
    active: 'bg-emerald-500',
    pending: 'bg-orange-400',
    disconnected: 'bg-gray-300',
}

// ─── Component ───────────────────────────────────────────────

export default function ConnectionsContent() {
    const connections = useAppStore((s) => s.connections)
    const setConnectionStatus = useAppStore((s) => s.setConnectionStatus)
    const checkDriveConnection = useAppStore((s) => s.checkDriveConnection)
    const checkOneDriveConnection = useAppStore((s) => s.checkOneDriveConnection)
    const checkSharePointConnection = useAppStore((s) => s.checkSharePointConnection)
    const checkTeamsConnection = useAppStore((s) => s.checkTeamsConnection)
    const checkJiraConnection = useAppStore((s) => s.checkJiraConnection)
    const checkSlackConnection = useAppStore((s) => s.checkSlackConnection)

    // Explorers
    const driveExplorerOpen = useAppStore((s) => s.driveExplorerOpen)
    const setDriveExplorerOpen = useAppStore((s) => s.setDriveExplorerOpen)
    const oneDriveExplorerOpen = useAppStore((s) => s.oneDriveExplorerOpen)
    const setOneDriveExplorerOpen = useAppStore((s) => s.setOneDriveExplorerOpen)
    const sharePointExplorerOpen = useAppStore((s) => s.sharePointExplorerOpen)
    const setSharePointExplorerOpen = useAppStore((s) => s.setSharePointExplorerOpen)
    const teamsExplorerOpen = useAppStore((s) => s.teamsExplorerOpen)
    const setTeamsExplorerOpen = useAppStore((s) => s.setTeamsExplorerOpen)
    const jiraExplorerOpen = useAppStore((s) => s.jiraExplorerOpen)
    const setJiraExplorerOpen = useAppStore((s) => s.setJiraExplorerOpen)
    const slackExplorerOpen = useAppStore((s) => s.slackExplorerOpen)
    const setSlackExplorerOpen = useAppStore((s) => s.setSlackExplorerOpen)

    // Check all connections on mount
    useEffect(() => {
        checkDriveConnection()
        checkOneDriveConnection()
        checkSharePointConnection()
        checkTeamsConnection()
        checkJiraConnection()
        checkSlackConnection()
    }, [checkDriveConnection, checkOneDriveConnection, checkSharePointConnection, checkTeamsConnection, checkJiraConnection, checkSlackConnection])

    // Compute stats
    const statuses = connectionDefs.map((c) => connections[c.key] || 'disconnected')
    const active = statuses.filter((s) => s === 'active').length
    const pending = statuses.filter((s) => s === 'pending').length
    const disconnected = statuses.filter((s) => s === 'disconnected').length

    async function handleDisconnect(def: ConnectionDef, e: React.MouseEvent) {
        e.stopPropagation()
        await fetch(def.disconnectUrl, { method: 'POST' })
        setConnectionStatus(def.key, 'disconnected')
    }

    function handleConnect(def: ConnectionDef) {
        window.location.href = def.connectUrl
    }

    function handleCardClick(def: ConnectionDef) {
        const status = connections[def.key] || 'disconnected'
        if (status !== 'active') return

        switch (def.key) {
            case 'google-drive':
                setDriveExplorerOpen(true)
                break
            case 'onedrive':
                setOneDriveExplorerOpen(true)
                break
            case 'sharepoint':
                setSharePointExplorerOpen(true)
                break
            case 'teams':
                setTeamsExplorerOpen(true)
                break
            case 'jira':
                setJiraExplorerOpen(true)
                break
            case 'slack':
                setSlackExplorerOpen(true)
                break
        }
    }

    return (
        <div className="space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Platform Connections</h1>
                <p className="text-sm text-gray-500">Configure and monitor your enterprise integrations</p>
            </div>

            {/* Card */}
            <div className="rounded-xl border border-gray-200 bg-white p-6">
                {/* Card header */}
                <div className="flex items-start justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Available Connections</h2>
                        <p className="text-sm text-gray-500">
                            {active} active · {pending} pending · {disconnected} disconnected
                        </p>
                    </div>
                    <button className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer">
                        <LinkIcon className="size-4" />
                        Add Connection
                    </button>
                </div>

                {/* Connection cards grid */}
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {connectionDefs.map((def) => {
                        const status = connections[def.key] || 'disconnected'
                        const isActive = status === 'active'

                        return (
                            <div
                                key={def.key}
                                onClick={isActive ? () => handleCardClick(def) : undefined}
                                className={`rounded-xl border p-5 transition-shadow hover:shadow-sm ${
                                    status === 'disconnected'
                                        ? 'border-gray-200 opacity-60'
                                        : status === 'pending'
                                            ? 'border-teal-300 border-dashed'
                                            : 'border-gray-200'
                                } ${isActive ? 'cursor-pointer' : ''}`}
                            >
                                {/* Name + status dot */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <Image src={def.logoUrl} alt={def.name} width={20} height={20} />
                                        <span className="text-sm font-semibold text-gray-900">{def.name}</span>
                                    </div>
                                    <span className={`size-2.5 rounded-full ${statusDot[status]}`} />
                                </div>

                                {/* Category + status text */}
                                <div className="mt-4 flex items-center justify-between">
                                    <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                                        {def.category}
                                    </span>
                                    <span className="text-xs text-gray-400">
                                        {isActive ? 'Connected' : 'Not connected'}
                                    </span>
                                </div>

                                {/* Action button */}
                                <div className="mt-4">
                                    {status === 'disconnected' ? (
                                        <button
                                            onClick={() => handleConnect(def)}
                                            className="w-full rounded-lg bg-primary-blue px-3 py-2 text-xs font-medium text-white hover:bg-primary-blue/90 transition-colors cursor-pointer"
                                        >
                                            Connect
                                        </button>
                                    ) : isActive ? (
                                        <button
                                            onClick={(e) => handleDisconnect(def, e)}
                                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                                        >
                                            Disconnect
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Explorer modals */}
            <GoogleDriveExplorer open={driveExplorerOpen} onClose={() => setDriveExplorerOpen(false)} />
            <OneDriveExplorer open={oneDriveExplorerOpen} onClose={() => setOneDriveExplorerOpen(false)} />
            <SharePointExplorer open={sharePointExplorerOpen} onClose={() => setSharePointExplorerOpen(false)} />
            <TeamsExplorer open={teamsExplorerOpen} onClose={() => setTeamsExplorerOpen(false)} />
            <JiraExplorer open={jiraExplorerOpen} onClose={() => setJiraExplorerOpen(false)} />
            <SlackExplorer open={slackExplorerOpen} onClose={() => setSlackExplorerOpen(false)} />
        </div>
    )
}
