import { cookies } from 'next/headers'
import dbConnect from '@/lib/db/mongoose'
import { User, Session, type IUser } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface SessionUser {
    userId: string
    email: string
    name: string
    picture: string
}

export interface CreateSessionInput {
    email: string
    name: string
    picture: string
    provider: 'google' | 'microsoft'
    providerId: string
}

// ─── Config ──────────────────────────────────────────────────

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const COOKIE_NAME = 'sessionId'

// ─── Session CRUD ────────────────────────────────────────────

export async function createSession(input: CreateSessionInput): Promise<void> {
    await dbConnect()

    // Upsert user — same provider+providerId = same user
    const user = await User.findOneAndUpdate(
        { provider: input.provider, providerId: input.providerId },
        {
            email: input.email,
            name: input.name,
            picture: input.picture,
            provider: input.provider,
            providerId: input.providerId,
        },
        { upsert: true, new: true },
    )

    // Create session
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS)
    const session = await Session.create({
        userId: user._id,
        expiresAt,
    })

    // Set session ID cookie
    const cookieStore = await cookies()
    cookieStore.set(COOKIE_NAME, session._id.toString(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        expires: expiresAt,
        sameSite: 'lax',
        path: '/',
    })
}

export async function getSession(): Promise<SessionUser | null> {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get(COOKIE_NAME)?.value
    if (!sessionId) return null

    await dbConnect()

    const session = await Session.findById(sessionId).populate<{ userId: IUser }>('userId')
    if (!session) return null

    // Check if expired
    if (session.expiresAt < new Date()) {
        await Session.findByIdAndDelete(sessionId)
        return null
    }

    const user = session.userId as IUser

    return {
        userId: user._id.toString(),
        email: user.email,
        name: user.name,
        picture: user.picture,
    }
}

export async function deleteSession(): Promise<void> {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get(COOKIE_NAME)?.value

    if (sessionId) {
        await dbConnect()
        await Session.findByIdAndDelete(sessionId)
    }

    cookieStore.delete(COOKIE_NAME)
}

/**
 * Convenience helper for API routes — returns userId string or null.
 */
export async function getSessionUserId(): Promise<string | null> {
    const session = await getSession()
    return session?.userId ?? null
}
