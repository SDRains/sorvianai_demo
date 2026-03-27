import mongoose, { Schema, type Document, type Types } from 'mongoose'

// ─── User ────────────────────────────────────────────────────

export interface IUser extends Document {
    _id: Types.ObjectId
    email: string
    name: string
    picture: string
    provider: 'google' | 'microsoft'
    providerId: string
    createdAt: Date
}

const UserSchema = new Schema<IUser>({
    email: { type: String, required: true },
    name: { type: String, required: true },
    picture: { type: String, default: '' },
    provider: { type: String, required: true, enum: ['google', 'microsoft'] },
    providerId: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
})

// Same person logging in again = same user
UserSchema.index({ provider: 1, providerId: 1 }, { unique: true })

// ─── Session ─────────────────────────────────────────────────

export interface ISession extends Document {
    _id: Types.ObjectId
    userId: Types.ObjectId | IUser
    expiresAt: Date
    createdAt: Date
}

const SessionSchema = new Schema<ISession>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
})

// Auto-delete expired sessions
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

// ─── Connection (OAuth tokens for services) ──────────────────

export interface IConnection extends Document {
    _id: Types.ObjectId
    userId: Types.ObjectId
    provider: 'google-drive' | 'onedrive' | 'sharepoint' | 'teams' | 'jira' | 'slack'
    accessToken: string
    refreshToken: string
    expiresAt: Date
    metadata: string
    createdAt: Date
}

const ConnectionSchema = new Schema<IConnection>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, required: true, enum: ['google-drive', 'onedrive', 'sharepoint', 'teams', 'jira', 'slack'] },
    accessToken: { type: String, required: true },
    refreshToken: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    metadata: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
})

// One connection per user per provider
ConnectionSchema.index({ userId: 1, provider: 1 }, { unique: true })

// ─── Model Exports ───────────────────────────────────────────
// Delete cached models during HMR so schema changes take effect
if (mongoose.models.User) delete mongoose.models.User
if (mongoose.models.Session) delete mongoose.models.Session
if (mongoose.models.Connection) delete mongoose.models.Connection

export const User = mongoose.model<IUser>('User', UserSchema)
export const Session = mongoose.model<ISession>('Session', SessionSchema)
export const Connection = mongoose.model<IConnection>('Connection', ConnectionSchema)
