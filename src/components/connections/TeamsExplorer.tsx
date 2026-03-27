'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react'
import {
    XIcon,
    Loader2Icon,
    ArrowLeftIcon,
    UsersIcon,
    HashIcon,
    SendIcon,
    BoldIcon,
    ItalicIcon,
    LinkIcon,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────

interface Team {
    id: string
    displayName: string
    description: string
}

interface Channel {
    id: string
    displayName: string
    description: string
}

interface TeamsMessage {
    id: string
    senderName: string
    body: string
    createdAt: string
}

interface Props {
    open: boolean
    onClose: () => void
}

// ─── Helpers ─────────────────────────────────────────────────

function formatTime(iso: string): string {
    const d = new Date(iso)
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    })
}

// ─── Component ───────────────────────────────────────────────

export default function TeamsExplorer({ open, onClose }: Props) {
    type Phase = 'teams' | 'channels' | 'messages'
    const [phase, setPhase] = useState<Phase>('teams')

    // Teams
    const [teams, setTeams] = useState<Team[]>([])
    const [loadingTeams, setLoadingTeams] = useState(false)
    const [selectedTeam, setSelectedTeam] = useState<Team | null>(null)

    // Channels
    const [channels, setChannels] = useState<Channel[]>([])
    const [loadingChannels, setLoadingChannels] = useState(false)
    const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null)

    // Messages
    const [messages, setMessages] = useState<TeamsMessage[]>([])
    const [loadingMessages, setLoadingMessages] = useState(false)
    const [nextLink, setNextLink] = useState<string | undefined>()
    const [loadingMore, setLoadingMore] = useState(false)

    // Compose
    const [composeText, setComposeText] = useState('')
    const [sending, setSending] = useState(false)

    // Error
    const [error, setError] = useState<string | null>(null)

    // Auto-scroll to bottom of messages
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // ─── Fetch Functions ─────────────────────────────────────

    const fetchTeams = useCallback(async () => {
        setLoadingTeams(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/teams/data')
            if (!res.ok) throw new Error('Failed to load teams')
            const data = await res.json()
            setTeams(data.teams || [])
        } catch {
            setError('Failed to load teams.')
        }
        setLoadingTeams(false)
    }, [])

    const fetchChannels = useCallback(async (teamId: string) => {
        setLoadingChannels(true)
        setError(null)
        try {
            const res = await fetch(`/api/connections/teams/data?teamId=${teamId}`)
            if (!res.ok) throw new Error('Failed to load channels')
            const data = await res.json()
            setChannels(data.channels || [])
        } catch {
            setError('Failed to load channels.')
        }
        setLoadingChannels(false)
    }, [])

    const fetchMessages = useCallback(async (teamId: string, channelId: string, append = false, skipToken?: string) => {
        if (append) {
            setLoadingMore(true)
        } else {
            setLoadingMessages(true)
            setError(null)
        }
        try {
            const params = new URLSearchParams({ teamId, channelId })
            if (skipToken) params.set('skipToken', skipToken)
            const res = await fetch(`/api/connections/teams/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load messages')
            const data = await res.json()

            if (append) {
                setMessages((prev) => [...(data.messages || []), ...prev])
            } else {
                setMessages(data.messages || [])
            }
            setNextLink(data.nextLink)
        } catch {
            setError('Failed to load messages.')
        }
        setLoadingMessages(false)
        setLoadingMore(false)
    }, [])

    // ─── Effects ─────────────────────────────────────────────

    useEffect(() => {
        if (open && phase === 'teams') fetchTeams()
    }, [open, phase, fetchTeams])

    useEffect(() => {
        if (open && phase === 'channels' && selectedTeam) fetchChannels(selectedTeam.id)
    }, [open, phase, selectedTeam, fetchChannels])

    useEffect(() => {
        if (open && phase === 'messages' && selectedTeam && selectedChannel) {
            fetchMessages(selectedTeam.id, selectedChannel.id)
        }
    }, [open, phase, selectedTeam, selectedChannel, fetchMessages])

    // Auto-scroll when new messages load
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    // ─── Navigation ──────────────────────────────────────────

    function selectTeam(team: Team) {
        setSelectedTeam(team)
        setPhase('channels')
    }

    function selectChannel(channel: Channel) {
        setSelectedChannel(channel)
        setPhase('messages')
    }

    function backToTeams() {
        setPhase('teams')
        setSelectedTeam(null)
        setSelectedChannel(null)
        setChannels([])
        setMessages([])
    }

    function backToChannels() {
        setPhase('channels')
        setSelectedChannel(null)
        setMessages([])
        setNextLink(undefined)
    }

    function handleClose() {
        onClose()
        setTimeout(() => {
            setPhase('teams')
            setSelectedTeam(null)
            setSelectedChannel(null)
            setTeams([])
            setChannels([])
            setMessages([])
            setNextLink(undefined)
            setComposeText('')
            setError(null)
        }, 200)
    }

    // ─── Send Message ────────────────────────────────────────

    async function handleSend() {
        if (!composeText.trim() || !selectedTeam || !selectedChannel || sending) return

        setSending(true)
        try {
            const res = await fetch('/api/connections/teams/data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamId: selectedTeam.id,
                    channelId: selectedChannel.id,
                    content: composeText,
                }),
            })

            if (!res.ok) throw new Error('Failed to send')
            const data = await res.json()

            // Append the new message to the list
            setMessages((prev) => [...prev, data.message])
            setComposeText('')
        } catch {
            setError('Failed to send message.')
        }
        setSending(false)
    }

    function applyFormat(tag: string) {
        const selection = window.getSelection()?.toString() || ''
        if (tag === 'a') {
            const url = prompt('Enter URL:')
            if (url) {
                setComposeText((prev) => prev + `<a href="${url}">${selection || url}</a>`)
            }
        } else {
            setComposeText((prev) => prev + `<${tag}>${selection}</${tag}>`)
        }
    }

    function handleLoadOlder() {
        if (nextLink && selectedTeam && selectedChannel) {
            fetchMessages(selectedTeam.id, selectedChannel.id, true, nextLink)
        }
    }

    // ─── Header title ────────────────────────────────────────

    let headerTitle = 'Microsoft Teams'
    let headerSub = 'Select a team'
    if (phase === 'channels' && selectedTeam) {
        headerTitle = selectedTeam.displayName
        headerSub = 'Select a channel'
    }
    if (phase === 'messages' && selectedChannel) {
        headerTitle = `# ${selectedChannel.displayName}`
        headerSub = selectedTeam?.displayName || ''
    }

    return (
        <Dialog open={open} onClose={handleClose} className="relative z-50">
            <DialogBackdrop
                transition
                className="fixed inset-0 bg-gray-900/50 transition-opacity duration-200 data-closed:opacity-0"
            />

            <div className="fixed inset-0 flex items-center justify-center p-4">
                <DialogPanel
                    transition
                    className="w-full max-w-3xl h-[80vh] flex flex-col rounded-2xl bg-white shadow-2xl transition-all duration-200 data-closed:scale-95 data-closed:opacity-0"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                        <div className="flex items-center gap-2">
                            {phase !== 'teams' && (
                                <button
                                    onClick={phase === 'channels' ? backToTeams : backToChannels}
                                    className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                                >
                                    <ArrowLeftIcon className="size-4" />
                                </button>
                            )}
                            <div>
                                <h2 className="text-lg font-bold text-gray-900">{headerTitle}</h2>
                                <p className="text-xs text-gray-500">{headerSub}</p>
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
                        {/* ─── Teams Phase ──────────────────────── */}
                        {phase === 'teams' && (
                            <>
                                {loadingTeams ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                        <p className="mt-3 text-sm text-gray-500">Loading teams...</p>
                                    </div>
                                ) : error ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <p className="text-sm text-red-500">{error}</p>
                                        <button onClick={fetchTeams} className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer">Try again</button>
                                    </div>
                                ) : teams.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <UsersIcon className="size-12 text-gray-300" />
                                        <p className="mt-3 text-sm text-gray-500">No teams found</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {teams.map((team) => (
                                            <button
                                                key={team.id}
                                                onClick={() => selectTeam(team)}
                                                className="w-full rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <UsersIcon className="size-5 text-indigo-500 shrink-0" />
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-gray-900">{team.displayName}</p>
                                                        {team.description && <p className="text-xs text-gray-400 truncate">{team.description}</p>}
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {/* ─── Channels Phase ──────────────────── */}
                        {phase === 'channels' && (
                            <>
                                {loadingChannels ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                        <p className="mt-3 text-sm text-gray-500">Loading channels...</p>
                                    </div>
                                ) : error ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <p className="text-sm text-red-500">{error}</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {channels.map((ch) => (
                                            <button
                                                key={ch.id}
                                                onClick={() => selectChannel(ch)}
                                                className="w-full rounded-xl border border-gray-200 p-4 text-left transition-all hover:shadow-sm hover:border-primary-blue/30 cursor-pointer"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <HashIcon className="size-4 text-gray-400 shrink-0" />
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-gray-900">{ch.displayName}</p>
                                                        {ch.description && <p className="text-xs text-gray-400 truncate">{ch.description}</p>}
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {/* ─── Messages Phase ──────────────────── */}
                        {phase === 'messages' && (
                            <>
                                {loadingMessages ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <Loader2Icon className="size-8 text-primary-blue animate-spin" />
                                        <p className="mt-3 text-sm text-gray-500">Loading messages...</p>
                                    </div>
                                ) : error && messages.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <p className="text-sm text-red-500">{error}</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Load older */}
                                        {nextLink && (
                                            <div className="flex justify-center pb-2">
                                                <button
                                                    onClick={handleLoadOlder}
                                                    disabled={loadingMore}
                                                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    {loadingMore && <Loader2Icon className="size-3 animate-spin" />}
                                                    {loadingMore ? 'Loading...' : 'Load older messages'}
                                                </button>
                                            </div>
                                        )}

                                        {messages.length === 0 ? (
                                            <p className="text-center text-sm text-gray-400 py-8">No messages yet</p>
                                        ) : (
                                            messages.map((msg) => (
                                                <div key={msg.id} className="flex gap-3">
                                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                                                        {msg.senderName.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-baseline gap-2">
                                                            <span className="text-sm font-semibold text-gray-900">{msg.senderName}</span>
                                                            <span className="text-xs text-gray-400">{formatTime(msg.createdAt)}</span>
                                                        </div>
                                                        <div
                                                            className="mt-0.5 text-sm text-gray-700 prose prose-sm max-w-none [&_a]:text-primary-blue [&_a]:underline"
                                                            dangerouslySetInnerHTML={{ __html: msg.body }}
                                                        />
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                        <div ref={messagesEndRef} />
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* ─── Compose Bar (messages phase only) ─── */}
                    {phase === 'messages' && !loadingMessages && (
                        <div className="border-t border-gray-200 px-6 py-3">
                            {/* Formatting toolbar */}
                            <div className="flex items-center gap-1 mb-2">
                                <button
                                    onClick={() => applyFormat('b')}
                                    className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                                    title="Bold"
                                >
                                    <BoldIcon className="size-4" />
                                </button>
                                <button
                                    onClick={() => applyFormat('i')}
                                    className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                                    title="Italic"
                                >
                                    <ItalicIcon className="size-4" />
                                </button>
                                <button
                                    onClick={() => applyFormat('a')}
                                    className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                                    title="Insert Link"
                                >
                                    <LinkIcon className="size-4" />
                                </button>
                            </div>

                            {/* Input + Send */}
                            <div className="flex items-end gap-2">
                                <textarea
                                    value={composeText}
                                    onChange={(e) => setComposeText(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault()
                                            handleSend()
                                        }
                                    }}
                                    placeholder="Type a message... (supports HTML)"
                                    rows={2}
                                    className="flex-1 resize-none rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-blue focus:border-transparent"
                                />
                                <button
                                    onClick={handleSend}
                                    disabled={!composeText.trim() || sending}
                                    className="rounded-lg bg-primary-blue p-2.5 text-white hover:bg-primary-blue/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {sending ? (
                                        <Loader2Icon className="size-4 animate-spin" />
                                    ) : (
                                        <SendIcon className="size-4" />
                                    )}
                                </button>
                            </div>
                        </div>
                    )}
                </DialogPanel>
            </div>
        </Dialog>
    )
}
