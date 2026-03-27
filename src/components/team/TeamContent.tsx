'use client'

import { UserPlusIcon } from 'lucide-react'

// ─── Data ────────────────────────────────────────────────────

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

// ─── Component ───────────────────────────────────────────────

export default function TeamContent() {
    const online = teamMembers.filter(m => m.status === 'Online').length

    return (
        <div className="space-y-6">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Team Management</h1>
                <p className="text-sm text-gray-500">Manage team access and roles</p>
            </div>

            {/* Card */}
            <div className="rounded-xl border border-gray-200 bg-white p-6">
                {/* Card header */}
                <div className="flex items-start justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Team Members</h2>
                        <p className="text-sm text-gray-500">
                            {teamMembers.length} members · {online} online
                        </p>
                    </div>
                    <button className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer">
                        <UserPlusIcon className="size-4" />
                        Invite
                    </button>
                </div>

                {/* Member rows */}
                <div className="mt-5 divide-y divide-gray-100">
                    {teamMembers.map((member) => (
                        <div key={member.email} className="flex items-center justify-between py-4">
                            <div className="flex items-center gap-3">
                                <div className={`flex size-10 items-center justify-center rounded-full text-xs font-semibold text-white ${member.color}`}>
                                    {member.initials}
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-gray-900">{member.name}</p>
                                    <p className="text-xs text-gray-400">{member.email}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                                    {member.role}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <span className={`size-2 rounded-full ${memberStatusDot[member.status]}`} />
                                    <span className="text-xs text-gray-500">{member.status}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}
