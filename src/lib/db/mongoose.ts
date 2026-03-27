import mongoose from 'mongoose'

const MONGODB_URI = process.env.MONGODB_URI!

if (!MONGODB_URI) {
    throw new Error('Please define the MONGODB_URI environment variable in .env.local')
}

// Cache the connection on the global object to survive HMR in development
const globalWithMongoose = globalThis as typeof globalThis & {
    _mongoosePromise?: Promise<typeof mongoose>
}

async function dbConnect(): Promise<typeof mongoose> {
    if (globalWithMongoose._mongoosePromise) {
        return globalWithMongoose._mongoosePromise
    }

    globalWithMongoose._mongoosePromise = mongoose.connect(MONGODB_URI)

    return globalWithMongoose._mongoosePromise
}

export default dbConnect
