'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react'
import {
    XIcon,
    Loader2Icon,
    ArrowLeftIcon,
    HashIcon,
    SendIcon,
    UsersIcon,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────

interface SlackChannel {
    id: string
    name: string
    topic: string
    purpose: string
    numMembers: number
}

interface SlackMessage {
    id: string
    senderName: string
    text: string
    createdAt: string
}

interface Props {
    open: boolean
    onClose: () => void
}

// ─── Helpers ─────────────────────────────────────────────────

function formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
    })
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    })
}

function getInitialColor(name: string): string {
    const colors = [
        'bg-blue-500', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-500',
        'bg-rose-500', 'bg-teal-500', 'bg-indigo-500', 'bg-pink-500',
    ]
    let hash = 0
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
    return colors[Math.abs(hash) % colors.length]
}

// ─── Component ───────────────────────────────────────────────

export default function SlackExplorer({ open, onClose }: Props) {
    const [phase, setPhase] = useState<'channels' | 'messages'>('channels')

    // Channels state
    const [channels, setChannels] = useState<SlackChannel[]>([])
    const [loadingChannels, setLoadingChannels] = useState(false)
    const [selectedChannel, setSelectedChannel] = useState<SlackChannel | null>(null)

    // Messages state
    const [messages, setMessages] = useState<SlackMessage[]>([])
    const [loadingMessages, setLoadingMessages] = useState(false)
    const [nextCursor, setNextCursor] = useState<string | undefined>()
    const [hasMore, setHasMore] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)

    // Compose
    const [composeText, setComposeText] = useState('')
    const [sending, setSending] = useState(false)

    // Error
    const [error, setError] = useState<string | null>(null)

    // Auto-scroll ref
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // ─── Fetch Channels ───────────────────────────────────────

    const fetchChannels = useCallback(async () => {
        setLoadingChannels(true)
        setError(null)
        try {
            const res = await fetch('/api/connections/slack/data')
            if (!res.ok) throw new Error('Failed to load channels')
            const data = await res.json()
            setChannels(data.channels || [])
        } catch {
            setError('Failed to load Slack channels.')
            setChannels([])
        }
        setLoadingChannels(false)
    }, [])

    // ─── Fetch Messages ───────────────────────────────────────

    const fetchMessages = useCallback(async (channelId: string, append = false, cursor?: string) => {
        if (append) {
            setLoadingMore(true)
        } else {
            setLoadingMessages(true)
            setError(null)
        }
        try {
            const params = new URLSearchParams({ channelId })
            if (cursor) params.set('cursor', cursor)
            const res = await fetch(`/api/connections/slack/data?${params.toString()}`)
            if (!res.ok) throw new Error('Failed to load messages')
            const data = await res.json()

            if (append) {
                // Older messages prepend (they go before current messages)
                setMessages((prev) => [...(data.messages || []), ...prev])
            } else {
                setMessages(data.messages || [])
            }
            setNextCursor(data.nextCursor)
            setHasMore(data.hasMore || false)
        } catch {
            setError('Failed to load messages.')
            if (!append) setMessages([])
        }
        setLoadingMessages(false)
        setLoadingMore(false)
    }, [])

    // ─── Effects ──────────────────────────────────────────────

    useEffect(() => {
        if (open && phase === 'channels') fetchChannels()
    }, [open, phase, fetchChannels])

    useEffect(() => {
        if (open && phase === 'messages' && selectedChannel) {
            fetchMessages(selectedChannel.id)
        }
    }, [open, phase, selectedChannel, fetchMessages])

    // Auto-scroll to bottom when messages change (only for initial load and new messages)
    useEffect(() => {
        if (!loadingMore) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }
    }, [messages, loadingMore])

    // ─── Navigation ───────────────────────────────────────────

    function selectChannel(channel: SlackChannel) {
        setSelectedChannel(channel)
        setPhase('messages')
        setError(null)
    }

    function backToChannels() {
        setPhase('channels')
        setSelectedChannel(null)
        setMessages([])
        setNextCursor(undefined)
        setHasMore(false)
        setComposeText('')
        setError(null)
    }

    function handleLoadOlder() {
        if (selectedChannel && hasMore && nextCursor) {
            fetchMessages(selectedChannel.id, true, nextCursor)
        }
    }

    // ─── Send Message ─────────────────────────────────────────

    async function handleSend() {
        if (!composeText.trim() || !selectedChannel || sending) return

        setSending(true)
        try {
            const res = await fetch('/api/connections/slack/data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    channelId: selectedChannel.id,
                    content: composeText,
                }),
            })

            if (!res.ok) throw new Error('Failed to send')
            const data = await res.json()

            setMessages((prev) => [...prev, data.message])
            setComposeText('')
        } catch {
            setError('Failed to send message.')
        }
        setSending(false)
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    // ─── Close ────────────────────────────────────────────────

    function handleClose() {
        onClose()
        setTimeout(() => {
            setPhase('channels')
            setSelectedChannel(null)
            setChannels([])
            setMessages([])
            setNextCursor(undefined)
            setHasMore(false)
            setComposeText('')
            setError(null)
        }, 200)
    }

    // ─── Render ───────────────────────────────────────────────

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
                        <div>
                            <div className="flex items-center gap-2">
                                {phase === 'messages' && (
                                    <button
                                        onClick={backToChannels}
                                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                                    >
                                        <ArrowLeftIcon className="size-4" />
                                    </button>
                                )}
                                <h2 className="text-lg font-bold text-gray-900">
                                    {phase === 'messages' && selectedChannel ? `# ${selectedChannel.name}` : 'Slack'}
                                </h2>
                            </div>
                            <p className="mt-1 text-sm text-gray-500">
                                {phase === 'channels'
                                    ? 'Select a channel'
                                    : selectedChannel?.topic || selectedChannel?.purpose || 'Slack channel'}
                            </p>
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
                        {/* ─── Channels Phase ────────────────────────── */}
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
                                        <button onClick={fetchChannels} className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer">
                                            Try again
                                        </button>
                                    </div>
                                ) : channels.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16">
                                        <HashIcon className="size-12 text-gray-300" />
                                        <p className="mt-3 text-sm text-gray-500">No channels found</p>
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        {channels.map((channel) => (
                                            <button
                                                key={channel.id}
                                                onClick={() => selectChannel(channel)}
                                                className="w-full rounded-lg px-4 py-3 text-left transition-colors hover:bg-gray-50 cursor-pointer"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <HashIcon className="size-4 text-gray-400 shrink-0" />
                                                        <span className="text-sm font-semibold text-gray-900">{channel.name}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1 text-xs text-gray-400 shrink-0">
                                                        <UsersIcon className="size-3" />
                                                        <span>{channel.numMembers}</span>
                                                    </div>
                                                </div>
                                                {(channel.topic || channel.purpose) && (
                                                    <p className="mt-1 ml-7 text-xs text-gray-500 truncate">
                                                        {channel.topic || channel.purpose}
                                                    </p>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {/* ─── Messages Phase ────────────────────────── */}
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
                                        <button
                                            onClick={() => selectedChannel && fetchMessages(selectedChannel.id)}
                                            className="mt-3 text-sm font-medium text-primary-blue hover:underline cursor-pointer"
                                        >
                                            Try again
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Load older */}
                                        {hasMore && (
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

                                        {messages.length === 0 && !loadingMessages ? (
                                            <div className="flex flex-col items-center justify-center py-16">
                                                <HashIcon className="size-12 text-gray-300" />
                                                <p className="mt-3 text-sm text-gray-500">No messages yet</p>
                                            </div>
                                        ) : (
                                            messages.map((msg, idx) => {
                                                // Show date separator if different day from previous
                                                const showDate = idx === 0 || formatDate(msg.createdAt) !== formatDate(messages[idx - 1].createdAt)
                                                return (
                                                    <div key={msg.id}>
                                                        {showDate && (
                                                            <div className="flex items-center gap-3 py-2">
                                                                <div className="flex-1 border-t border-gray-200" />
                                                                <span className="text-xs font-medium text-gray-400">{formatDate(msg.createdAt)}</span>
                                                                <div className="flex-1 border-t border-gray-200" />
                                                            </div>
                                                        )}
                                                        <div className="flex items-start gap-3">
                                                            <div className={`size-8 rounded-lg ${getInitialColor(msg.senderName)} flex items-center justify-center shrink-0`}>
                                                                <span className="text-xs font-bold text-white">
                                                                    {msg.senderName.charAt(0).toUpperCase()}
                                                                </span>
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="flex items-baseline gap-2">
                                                                    <span className="text-sm font-bold text-gray-900">{msg.senderName}</span>
                                                                    <span className="text-[11px] text-gray-400">{formatTime(msg.createdAt)}</span>
                                                                </div>
                                                                <p className="text-sm text-gray-700 whitespace-pre-wrap break-words mt-0.5">{msg.text}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            })
                                        )}

                                        <div ref={messagesEndRef} />
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Compose bar (messages phase only) */}
                    {phase === 'messages' && selectedChannel && (
                        <div className="border-t border-gray-200 px-6 py-3">
                            {error && messages.length > 0 && (
                                <p className="text-xs text-red-500 mb-2">{error}</p>
                            )}
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={composeText}
                                    onChange={(e) => setComposeText(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder={`Message #${selectedChannel.name}`}
                                    className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-blue/50 focus:border-primary-blue"
                                />
                                <button
                                    onClick={handleSend}
                                    disabled={!composeText.trim() || sending}
                                    className="rounded-lg bg-primary-blue p-2 text-white hover:bg-primary-blue/90 transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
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
