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

// ─── CrawlJob ──────────────────────────────────────────────

export interface ICrawlJobProgress {
    totalFiles: number
    discoveredFiles: number
    parsedFiles: number
    embeddedFiles: number
    failedFiles: number
    currentStep: 'crawling' | 'parsing' | 'enriching' | 'embedding'
}

export interface ICrawlJob extends Document {
    _id: Types.ObjectId
    userId: Types.ObjectId
    status: 'pending' | 'crawling' | 'parsing' | 'enriching' | 'embedding' | 'completed' | 'failed'
    providers: string[]
    progress: ICrawlJobProgress
    error: string | null
    startedAt: Date
    completedAt: Date | null
    createdAt: Date
}

const CrawlJobSchema = new Schema<ICrawlJob>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
        type: String,
        required: true,
        enum: ['pending', 'crawling', 'parsing', 'enriching', 'embedding', 'completed', 'failed'],
        default: 'pending',
    },
    providers: [{ type: String }],
    progress: {
        totalFiles: { type: Number, default: 0 },
        discoveredFiles: { type: Number, default: 0 },
        parsedFiles: { type: Number, default: 0 },
        embeddedFiles: { type: Number, default: 0 },
        failedFiles: { type: Number, default: 0 },
        currentStep: { type: String, default: 'crawling' },
    },
    error: { type: String, default: null },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
})

CrawlJobSchema.index({ userId: 1, createdAt: -1 })

// ─── CrawlDocument ─────────────────────────────────────────

export interface ICrawlDocument extends Document {
    _id: Types.ObjectId
    jobId: Types.ObjectId
    userId: Types.ObjectId
    provider: string
    fileId: string
    fileName: string
    filePath: string
    mimeType: string
    fileSize: number
    modifiedAt: Date
    webUrl: string | null
    parentId: string | null
    isFolder: boolean
    status: 'discovered' | 'downloaded' | 'parsed' | 'enriched' | 'embedded' | 'skipped' | 'failed'
    error: string | null
    chunkCount: number
    createdAt: Date
}

const CrawlDocumentSchema = new Schema<ICrawlDocument>({
    jobId: { type: Schema.Types.ObjectId, ref: 'CrawlJob', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, required: true },
    fileId: { type: String, required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, default: 0 },
    modifiedAt: { type: Date },
    webUrl: { type: String, default: null },
    parentId: { type: String, default: null },
    isFolder: { type: Boolean, default: false },
    status: {
        type: String,
        required: true,
        enum: ['discovered', 'downloaded', 'parsed', 'enriched', 'embedded', 'skipped', 'failed'],
        default: 'discovered',
    },
    error: { type: String, default: null },
    chunkCount: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
})

CrawlDocumentSchema.index({ jobId: 1, status: 1 })
CrawlDocumentSchema.index({ userId: 1, provider: 1 })

// ─── Model Exports ───────────────────────────────────────────
// Delete cached models during HMR so schema changes take effect
if (mongoose.models.User) delete mongoose.models.User
if (mongoose.models.Session) delete mongoose.models.Session
if (mongoose.models.Connection) delete mongoose.models.Connection
if (mongoose.models.CrawlJob) delete mongoose.models.CrawlJob
if (mongoose.models.CrawlDocument) delete mongoose.models.CrawlDocument

export const User = mongoose.model<IUser>('User', UserSchema)
export const Session = mongoose.model<ISession>('Session', SessionSchema)
export const Connection = mongoose.model<IConnection>('Connection', ConnectionSchema)
export const CrawlJob = mongoose.model<ICrawlJob>('CrawlJob', CrawlJobSchema)
export const CrawlDocument = mongoose.model<ICrawlDocument>('CrawlDocument', CrawlDocumentSchema)
