'use client'

import { useEffect } from "react";
import Navbar from "@/components/globals/Navbar";
import DashboardContent from "@/components/home/DashboardContent";
import ConnectionsContent from "@/components/connections/ConnectionsContent";
import KnowledgeBaseContent from "@/components/knowledge-base/KnowledgeBaseContent";
import TeamContent from "@/components/team/TeamContent";
import ToolsContent from "@/components/tools/ToolsContent";
import { useAppStore, type User } from "@/store/useAppStore";

interface Props {
    user: User
}

function PlaceholderPage({ title }: { title: string }) {
    return (
        <div className="flex items-center justify-center min-h-[60vh]">
            <div className="text-center">
                <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
                <p className="mt-2 text-sm text-gray-500">This page is coming soon.</p>
            </div>
        </div>
    )
}

const pageComponents: Record<string, React.ReactNode> = {
    'dashboard': <DashboardContent />,
    'knowledge-base': <KnowledgeBaseContent />,
    'connections': <ConnectionsContent />,
    'tools': <ToolsContent />,
    'security': <PlaceholderPage title="Security" />,
    'team': <TeamContent />,
    'settings': <PlaceholderPage title="Settings" />,
}

export default function DashboardComponent({ user }: Props) {
    const activePage = useAppStore((state) => state.activePage)
    const setUser = useAppStore((state) => state.setUser)
    const setActivePage = useAppStore((state) => state.setActivePage)
    const checkDriveConnection = useAppStore((state) => state.checkDriveConnection)
    const checkOneDriveConnection = useAppStore((state) => state.checkOneDriveConnection)
    const checkSharePointConnection = useAppStore((state) => state.checkSharePointConnection)
    const checkTeamsConnection = useAppStore((state) => state.checkTeamsConnection)
    const checkJiraConnection = useAppStore((state) => state.checkJiraConnection)
    const checkSlackConnection = useAppStore((state) => state.checkSlackConnection)

    // Hydrate user into Zustand from server props
    useEffect(() => {
        setUser(user)
    }, [user, setUser])

    // Handle redirect from connection OAuth callbacks
    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const connectedParam = ['gdrive', 'onedrive', 'sharepoint', 'teams', 'jira', 'slack'].find(
            (key) => params.get(key) === 'connected'
        )
        if (connectedParam) {
            setActivePage('connections')
            if (connectedParam === 'gdrive') checkDriveConnection()
            if (connectedParam === 'onedrive') checkOneDriveConnection()
            if (connectedParam === 'sharepoint') checkSharePointConnection()
            if (connectedParam === 'teams') checkTeamsConnection()
            if (connectedParam === 'jira') checkJiraConnection()
            if (connectedParam === 'slack') checkSlackConnection()
            window.history.replaceState({}, '', '/')
        }
    }, [setActivePage, checkDriveConnection, checkOneDriveConnection, checkSharePointConnection, checkTeamsConnection, checkJiraConnection, checkSlackConnection])

    return (
        <Navbar>
            {pageComponents[activePage] ?? <DashboardContent />}
        </Navbar>
    )
}
