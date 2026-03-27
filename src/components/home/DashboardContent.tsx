'use client'

import {
    MonitorIcon,
    UploadIcon,
    ClockIcon,
    AlertTriangleIcon,
    ChevronRightIcon,
    UserPlusIcon,
} from 'lucide-react'

// ─── Stats Cards ─────────────────────────────────────────────

const stats = [
    { label: 'TICKETS TODAY', value: '284', change: '+12%', positive: true },
    { label: 'AUTO-RESOLVED', value: '71.2%', change: '+3.4%', positive: true },
    { label: 'AVG RESPONSE', value: '1.8s', change: '-0.4s', positive: true },
    { label: 'PII DETECTIONS', value: '23', change: '+5', positive: false },
]

function StatsRow() {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-gray-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-gray-200">
            {stats.map((stat) => (
                <div key={stat.label} className="px-6 py-5">
                    <p className="text-xs font-semibold tracking-wider text-gray-500 uppercase">{stat.label}</p>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-gray-900">{stat.value}</span>
                        <span className={`text-sm font-medium ${stat.positive ? 'text-emerald-600' : 'text-red-500'}`}>
                            {stat.change}
                        </span>
                    </div>
                </div>
            ))}
        </div>
    )
}

// ─── Knowledge Bases ─────────────────────────────────────────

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

function KnowledgeBases() {
    const totalChunks = kbSources.reduce((sum, s) => sum + s.chunks, 0).toLocaleString()
    return (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-start justify-between">
                <div>
                    <h2 className="text-lg font-bold text-gray-900">Knowledge Bases</h2>
                    <p className="text-sm text-gray-500">{kbSources.length} sources · {totalChunks} embedded chunks</p>
                </div>
                <button className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 transition-colors cursor-pointer">
                    <UploadIcon className="size-4" />
                    Add Source
                </button>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {kbSources.map((source) => (
                    <div key={source.name} className="rounded-xl border border-gray-200 p-4 hover:shadow-sm transition-shadow">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2">
                                <MonitorIcon className="size-4 text-gray-400" />
                                <span className="text-sm font-semibold text-gray-900">{source.name}</span>
                            </div>
                            <span className={`mt-1 size-2.5 rounded-full ${statusDot[source.status]}`} />
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{source.platform}</span>
                            <span className="text-xs text-gray-400">|</span>
                            <span className="text-xs text-gray-500">{source.docs} docs</span>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs text-gray-400">
                            <span>{source.chunks.toLocaleString()} chunks</span>
                            <span className={source.status === 'stale' ? 'text-orange-500' : ''}>{source.lastSync}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

// ─── Team Members ────────────────────────────────────────────

type TeamMember = {
    initials: string
    name: string
    email: string
    role: string
    status: 'Online' | 'Away' | 'Offline'
    color: string
}

const teamMembers: TeamMember[] = [
    { initials: 'SM', name: 'Sarah Mitchell', email: 's.mitchell@layerform.io', role: 'Admin', status: 'Online', color: 'bg-primary-blue' },
    { initials: 'DP', name: 'David Park', email: 'd.park@layerform.io', role: 'Support Manager', status: 'Online', color: 'bg-emerald-600' },
    { initials: 'PS', name: 'Priya Sharma', email: 'p.sharma@layerform.io', role: 'Security Analyst', status: 'Away', color: 'bg-teal-600' },
    { initials: 'MJ', name: 'Marcus Johnson', email: 'm.johnson@layerform.io', role: 'Agent', status: 'Online', color: 'bg-indigo-600' },
    { initials: 'LN', name: 'Lisa Nakamura', email: 'l.nakamura@layerform.io', role: 'Agent', status: 'Offline', color: 'bg-violet-600' },
]

const memberStatusDot: Record<TeamMember['status'], string> = {
    Online: 'bg-emerald-500',
    Away: 'bg-amber-400',
    Offline: 'bg-gray-300',
}

function TeamMembers() {
    const online = teamMembers.filter(m => m.status === 'Online').length
    return (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-start justify-between">
                <div>
                    <h2 className="text-lg font-bold text-gray-900">Team Members</h2>
                    <p className="text-sm text-gray-500">{teamMembers.length} members · {online} online</p>
                </div>
                <button className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer">
                    <UserPlusIcon className="size-4" />
                    Invite
                </button>
            </div>

            <div className="mt-5 divide-y divide-gray-100">
                {teamMembers.map((member) => (
                    <div key={member.email} className="flex items-center justify-between py-3.5">
                        <div className="flex items-center gap-3">
                            <div className={`flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white ${member.color}`}>
                                {member.initials}
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-gray-900">{member.name}</p>
                                <p className="text-xs text-gray-400">{member.email}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">{member.role}</span>
                            <div className="flex items-center gap-1.5">
                                <span className={`size-2 rounded-full ${memberStatusDot[member.status]}`} />
                                <span className="text-xs text-gray-500">{member.status}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

// ─── Recent Support Tickets ──────────────────────────────────

type Ticket = {
    id: string
    subject: string
    pii?: boolean
    customer: string
    priority: 'Critical' | 'High' | 'Medium' | 'Low'
    status: 'Auto-Resolved' | 'Agent Review' | 'Blocked — PII'
    confidence: number
    time: string
}

const tickets: Ticket[] = [
    { id: 'TK-4821', subject: 'Coupon not applying at checkout', customer: 'Maria Gonzalez', priority: 'Medium', status: 'Auto-Resolved', confidence: 94, time: '2 min ago' },
    { id: 'TK-4820', subject: 'Request to update payment method on file', pii: true, customer: 'James Whitfield', priority: 'High', status: 'Agent Review', confidence: 62, time: '8 min ago' },
    { id: 'TK-4819', subject: 'Missing items from online grocery order #90812', customer: 'Aisha Patel', priority: 'Medium', status: 'Auto-Resolved', confidence: 91, time: '14 min ago' },
    { id: 'TK-4818', subject: 'Loyalty points not credited for last 3 purchases', customer: 'Robert Chen', priority: 'Low', status: 'Auto-Resolved', confidence: 97, time: '22 min ago' },
    { id: 'TK-4817', subject: 'Requesting SSN correction on employee tax form', pii: true, customer: 'Internal — Diane Morales', priority: 'Critical', status: 'Blocked — PII', confidence: 0, time: '31 min ago' },
]

const priorityDot: Record<Ticket['priority'], string> = {
    Critical: 'bg-red-500',
    High: 'bg-orange-500',
    Medium: 'bg-amber-400',
    Low: 'bg-emerald-500',
}

const statusBadge: Record<Ticket['status'], string> = {
    'Auto-Resolved': 'bg-emerald-50 text-emerald-700',
    'Agent Review': 'bg-amber-50 text-amber-700',
    'Blocked — PII': 'bg-red-50 text-red-600',
}

function ConfidenceBar({ value }: { value: number }) {
    const color = value >= 90 ? 'bg-teal-500' : value >= 60 ? 'bg-amber-400' : 'bg-gray-300'
    return (
        <div className="flex items-center gap-2">
            <div className="h-2 w-20 rounded-full bg-gray-200 overflow-hidden">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
            </div>
            <span className="text-xs text-gray-600 tabular-nums">{value}%</span>
        </div>
    )
}

function RecentTickets() {
    return (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-start justify-between">
                <div>
                    <h2 className="text-lg font-bold text-gray-900">Recent Support Tickets</h2>
                    <p className="text-sm text-gray-500">Live pipeline — last 60 minutes</p>
                </div>
                <button className="inline-flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer">
                    View All
                    <ChevronRightIcon className="size-4" />
                </button>
            </div>

            <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-gray-200 text-xs font-semibold uppercase tracking-wider text-gray-500">
                            <th className="pb-3 pr-4">Ticket</th>
                            <th className="pb-3 pr-4">Subject</th>
                            <th className="pb-3 pr-4">Customer</th>
                            <th className="pb-3 pr-4">Priority</th>
                            <th className="pb-3 pr-4">Status</th>
                            <th className="pb-3 pr-4">Confidence</th>
                            <th className="pb-3">Time</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {tickets.map((ticket) => (
                            <tr key={ticket.id} className="group">
                                <td className="py-3.5 pr-4">
                                    <span className="font-medium text-primary-blue">{ticket.id}</span>
                                </td>
                                <td className="py-3.5 pr-4">
                                    <div className="flex items-center gap-2">
                                        <span className="text-gray-900">{ticket.subject}</span>
                                        {ticket.pii && (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-600">
                                                <AlertTriangleIcon className="size-3" />
                                                PII
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="py-3.5 pr-4 text-gray-600">{ticket.customer}</td>
                                <td className="py-3.5 pr-4">
                                    <div className="flex items-center gap-2">
                                        <span className={`size-2 rounded-full ${priorityDot[ticket.priority]}`} />
                                        <span className="text-gray-600">{ticket.priority}</span>
                                    </div>
                                </td>
                                <td className="py-3.5 pr-4">
                                    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${statusBadge[ticket.status]}`}>
                                        {ticket.status}
                                    </span>
                                </td>
                                <td className="py-3.5 pr-4">
                                    {ticket.confidence > 0 ? (
                                        <ConfidenceBar value={ticket.confidence} />
                                    ) : (
                                        <span className="text-xs text-gray-400">—</span>
                                    )}
                                </td>
                                <td className="py-3.5 whitespace-nowrap">
                                    <div className="flex items-center gap-1 text-gray-400">
                                        <ClockIcon className="size-3.5" />
                                        <span className="text-xs">{ticket.time}</span>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}

// ─── Main Dashboard Content ──────────────────────────────────

export default function DashboardContent() {
    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
                <p className="text-sm text-gray-500">Overview of your AI middleware pipeline</p>
            </div>

            {/* Stats Row */}
            <StatsRow />

            {/* Knowledge Bases */}
            <KnowledgeBases />

            {/* Team Members */}
            <TeamMembers />

            {/* Recent Tickets */}
            <RecentTickets />
        </div>
    )
}
