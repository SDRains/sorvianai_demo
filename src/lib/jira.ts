import dbConnect from '@/lib/db/mongoose'
import { Connection } from '@/lib/db/models'

// ─── Types ───────────────────────────────────────────────────

export interface JiraTokens {
    accessToken: string
    refreshToken: string
    expiresAt: number
}

export interface JiraProject {
    id: string
    key: string
    name: string
    avatarUrl: string
    lead: string
    projectTypeKey: string
}

export interface JiraIssue {
    id: string
    key: string
    summary: string
    status: string
    statusCategory: string
    priority: string
    assignee: string | null
    webUrl: string
}

// ─── JSM Service Desk Types ─────────────────────────────────

export interface JsmServiceDesk {
    id: string
    projectId: string
    projectName: string
    projectKey: string
}

export interface JsmQueue {
    id: string
    name: string
    issueCount: number
}

export interface JsmRequest {
    issueId: string
    issueKey: string
    summary: string
    status: string
    reporter: string | null
    createdDate: string
    webUrl: string
}

// ─── Insight / Assets Types ─────────────────────────────────

export interface InsightObjectSchema {
    id: number
    name: string
    objectSchemaKey: string
    description: string
    objectCount: number
}

export interface InsightObjectType {
    id: number
    name: string
    description: string
    objectCount: number
    iconUrl: string
}

export interface InsightObject {
    id: number
    label: string
    objectKey: string
    objectTypeName: string
    created: string
    updated: string
    attributes: { name: string; value: string }[]
}

// ─── Scopes ─────────────────────────────────────────────────

export const JIRA_SCOPES = 'read:jira-work read:jira-user read:servicedesk-request read:servicemanagement-insight-objects offline_access'

// ─── Token Storage (MongoDB) ─────────────────────────────────

const PROVIDER = 'jira'

export async function storeJiraTokens(userId: string, tokens: JiraTokens, cloudId: string): Promise<void> {
    await dbConnect()
    await Connection.findOneAndUpdate(
        { userId, provider: PROVIDER },
        {
            userId,
            provider: PROVIDER,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresAt: new Date(tokens.expiresAt),
            metadata: JSON.stringify({ cloudId }),
        },
        { upsert: true, new: true },
    )
}

export async function getJiraTokens(userId: string): Promise<(JiraTokens & { cloudId: string }) | null> {
    await dbConnect()
    const conn = await Connection.findOne({ userId, provider: PROVIDER })
    if (!conn) return null

    let cloudId = ''
    try {
        const meta = JSON.parse(conn.metadata || '{}')
        cloudId = meta.cloudId || ''
    } catch {
        cloudId = ''
    }

    return {
        accessToken: conn.accessToken,
        refreshToken: conn.refreshToken,
        expiresAt: conn.expiresAt.getTime(),
        cloudId,
    }
}

export async function deleteJiraTokens(userId: string): Promise<void> {
    await dbConnect()
    await Connection.deleteOne({ userId, provider: PROVIDER })
}

// ─── Token Refresh ───────────────────────────────────────────

async function refreshAccessToken(userId: string, refreshToken: string, cloudId: string): Promise<JiraTokens> {
    const response = await fetch('https://auth.atlassian.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            grant_type: 'refresh_token',
            client_id: process.env.JIRA_CLIENT_ID!,
            client_secret: process.env.JIRA_CLIENT_SECRET!,
            refresh_token: refreshToken,
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Jira token refresh failed: ${error}`)
    }

    const data = await response.json()

    const newTokens: JiraTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
    }

    await storeJiraTokens(userId, newTokens, cloudId)
    return newTokens
}

export async function getValidAccessToken(userId: string): Promise<{ accessToken: string; cloudId: string }> {
    const tokens = await getJiraTokens(userId)
    if (!tokens) throw new Error('No Jira tokens found')

    if (tokens.expiresAt < Date.now() + 5 * 60 * 1000) {
        const refreshed = await refreshAccessToken(userId, tokens.refreshToken, tokens.cloudId)
        return { accessToken: refreshed.accessToken, cloudId: tokens.cloudId }
    }

    return { accessToken: tokens.accessToken, cloudId: tokens.cloudId }
}

// ─── Atlassian Accessible Resources ─────────────────────────

interface AccessibleResource {
    id: string
    url: string
    name: string
    scopes: string[]
}

export async function getCloudId(accessToken: string): Promise<string> {
    const response = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Failed to get accessible resources: ${error}`)
    }

    const resources: AccessibleResource[] = await response.json()

    if (resources.length === 0) {
        throw new Error('No accessible Jira sites found')
    }

    return resources[0].id
}

// ─── Jira REST API ──────────────────────────────────────────

interface JiraProjectSearchResponse {
    values: {
        id: string
        key: string
        name: string
        avatarUrls: { '48x48': string }
        lead?: { displayName: string }
        projectTypeKey: string
    }[]
    total: number
}

export async function listProjects(userId: string): Promise<JiraProject[]> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/project/search?maxResults=50&orderBy=name`,
        { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Jira projects API error: ${error}`)
    }

    const data: JiraProjectSearchResponse = await response.json()

    return (data.values || []).map((p) => ({
        id: p.id,
        key: p.key,
        name: p.name,
        avatarUrl: p.avatarUrls['48x48'] || '',
        lead: p.lead?.displayName || '',
        projectTypeKey: p.projectTypeKey,
    }))
}

interface JiraSearchResponse {
    issues: {
        id: string
        key: string
        self: string
        fields: {
            summary: string
            status: { name: string; statusCategory: { key: string } } | null
            priority: { name: string } | null
            assignee: { displayName: string } | null
        }
    }[]
    total: number
    startAt: number
    maxResults: number
}

export async function listIssues(
    userId: string,
    projectKey: string,
    startAt = 0,
): Promise<{ issues: JiraIssue[]; total: number; startAt: number; maxResults: number }> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    const jql = `project = ${projectKey} ORDER BY updated DESC`

    // Use POST /search to avoid URL-encoding issues with complex JQL
    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/search`,
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                jql,
                maxResults: 25,
                startAt,
                fields: ['summary', 'status', 'priority', 'assignee'],
            }),
        },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Jira issues API error (${response.status}): ${error}`)
    }

    const data: JiraSearchResponse = await response.json()

    const siteUrl = data.issues.length > 0
        ? data.issues[0].self.split('/rest/')[0]
        : `https://api.atlassian.com/ex/jira/${cloudId}`

    return {
        issues: (data.issues || []).map((i) => ({
            id: i.id,
            key: i.key,
            summary: i.fields.summary || '',
            status: i.fields.status?.name || 'Unknown',
            statusCategory: i.fields.status?.statusCategory?.key || 'undefined',
            priority: i.fields.priority?.name || 'None',
            assignee: i.fields.assignee?.displayName || null,
            webUrl: `${siteUrl}/browse/${i.key}`,
        })),
        total: data.total,
        startAt: data.startAt,
        maxResults: data.maxResults,
    }
}

// ─── JSM Service Desk API ───────────────────────────────────

const JSM_HEADERS = {
    Accept: 'application/json',
    'X-ExperimentalApi': 'opt-in',
}

interface RawServiceDeskResponse {
    size: number
    start: number
    limit: number
    isLastPage: boolean
    values: {
        id: string
        projectId: string
        projectName: string
        projectKey: string
    }[]
}

export async function listServiceDesks(userId: string): Promise<JsmServiceDesk[]> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/servicedeskapi/servicedesk`,
        { headers: { ...JSM_HEADERS, Authorization: `Bearer ${accessToken}` } },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`JSM service desks API error (${response.status}): ${error}`)
    }

    const data: RawServiceDeskResponse = await response.json()

    return (data.values || []).map((sd) => ({
        id: sd.id,
        projectId: sd.projectId,
        projectName: sd.projectName,
        projectKey: sd.projectKey,
    }))
}

interface RawQueueResponse {
    size: number
    start: number
    limit: number
    isLastPage: boolean
    values: {
        id: string
        name: string
        issueCount: number
    }[]
}

export async function listQueues(userId: string, serviceDeskId: string): Promise<JsmQueue[]> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/servicedeskapi/servicedesk/${serviceDeskId}/queue`,
        { headers: { ...JSM_HEADERS, Authorization: `Bearer ${accessToken}` } },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`JSM queues API error (${response.status}): ${error}`)
    }

    const data: RawQueueResponse = await response.json()

    return (data.values || []).map((q) => ({
        id: q.id,
        name: q.name,
        issueCount: q.issueCount,
    }))
}

interface RawQueueIssueValue {
    issueId: string
    issueKey: string
    requestFieldValues: { fieldId: string; label: string; value: unknown }[]
    currentStatus: { status: string; statusDate?: { iso8601: string } }
    reporter?: { displayName: string } | null
    createdDate?: { iso8601: string }
    _links?: { web?: string }
}

interface RawQueueIssuesResponse {
    size: number
    start: number
    limit: number
    isLastPage: boolean
    values: RawQueueIssueValue[]
}

export async function listRequests(
    userId: string,
    serviceDeskId: string,
    queueId: string,
    startAt = 0,
): Promise<{ requests: JsmRequest[]; total: number; startAt: number; isLastPage: boolean }> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/servicedeskapi/servicedesk/${serviceDeskId}/queue/${queueId}/issue?start=${startAt}&limit=25`,
        { headers: { ...JSM_HEADERS, Authorization: `Bearer ${accessToken}` } },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`JSM requests API error (${response.status}): ${error}`)
    }

    const data: RawQueueIssuesResponse = await response.json()

    // Extract summary from requestFieldValues
    function getSummary(rv: RawQueueIssueValue): string {
        const summaryField = rv.requestFieldValues?.find((f) => f.fieldId === 'summary')
        if (summaryField && typeof summaryField.value === 'string') return summaryField.value
        return rv.issueKey
    }

    return {
        requests: (data.values || []).map((rv) => ({
            issueId: rv.issueId,
            issueKey: rv.issueKey,
            summary: getSummary(rv),
            status: rv.currentStatus?.status || 'Unknown',
            reporter: rv.reporter?.displayName || null,
            createdDate: rv.createdDate?.iso8601 || '',
            webUrl: rv._links?.web || '',
        })),
        total: data.size,
        startAt: data.start,
        isLastPage: data.isLastPage,
    }
}

// ─── Insight / Assets API ───────────────────────────────────

// Module-level cache for workspace IDs (cleared on server restart)
const workspaceIdCache = new Map<string, string>()

async function getAssetsWorkspaceId(accessToken: string, cloudId: string): Promise<string> {
    const cached = workspaceIdCache.get(cloudId)
    if (cached) return cached

    const response = await fetch(
        `https://api.atlassian.com/ex/jira/${cloudId}/rest/servicedeskapi/assets/workspace`,
        { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } },
    )

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`Assets workspace API error (${response.status}): ${error}`)
    }

    const data = await response.json()
    const workspaceId = data?.values?.[0]?.workspaceId
    if (!workspaceId) throw new Error('No Assets workspace found')

    workspaceIdCache.set(cloudId, workspaceId)
    return workspaceId
}

interface RawObjectSchemaListResponse {
    objectschemas: {
        id: number
        name: string
        objectSchemaKey: string
        description: string
        objectCount: number
    }[]
}

export async function listObjectSchemas(userId: string): Promise<InsightObjectSchema[]> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    // Try the legacy Assets API first
    const legacyUrl = `https://api.atlassian.com/ex/jira/${cloudId}/rest/assets/1.0/objectschema/list`
    const legacyResponse = await fetch(legacyUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (legacyResponse.ok) {
        const data: RawObjectSchemaListResponse = await legacyResponse.json()
        return (data.objectschemas || []).map((s) => ({
            id: s.id,
            name: s.name,
            objectSchemaKey: s.objectSchemaKey,
            description: s.description || '',
            objectCount: s.objectCount,
        }))
    }

    // Fallback to newer workspace-based API
    const workspaceId = await getAssetsWorkspaceId(accessToken, cloudId)
    const newUrl = `https://api.atlassian.com/jsm/assets/workspace/${workspaceId}/v1/objectschema/list`
    const newResponse = await fetch(newUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (!newResponse.ok) {
        const error = await newResponse.text()
        throw new Error(`Assets schemas API error (${newResponse.status}): ${error}`)
    }

    const newData = await newResponse.json()
    const schemas = newData.values || newData.objectschemas || []
    return schemas.map((s: { id: number; name: string; objectSchemaKey: string; description: string; objectCount: number }) => ({
        id: s.id,
        name: s.name,
        objectSchemaKey: s.objectSchemaKey,
        description: s.description || '',
        objectCount: s.objectCount || 0,
    }))
}

interface RawObjectType {
    id: number
    name: string
    description: string
    objectCount: number
    icon?: { url48?: string }
    parentObjectTypeId?: number | null
}

export async function listObjectTypes(userId: string, schemaId: string): Promise<InsightObjectType[]> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    // Try legacy API first
    const legacyUrl = `https://api.atlassian.com/ex/jira/${cloudId}/rest/assets/1.0/objectschema/${schemaId}/objecttypes`
    const legacyResponse = await fetch(legacyUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (legacyResponse.ok) {
        const data: RawObjectType[] = await legacyResponse.json()
        return data.map((ot) => ({
            id: ot.id,
            name: ot.name,
            description: ot.description || '',
            objectCount: ot.objectCount,
            iconUrl: ot.icon?.url48 || '',
        }))
    }

    // Fallback to newer workspace-based API
    const workspaceId = await getAssetsWorkspaceId(accessToken, cloudId)
    const newUrl = `https://api.atlassian.com/jsm/assets/workspace/${workspaceId}/v1/objectschema/${schemaId}/objecttypes`
    const newResponse = await fetch(newUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (!newResponse.ok) {
        const error = await newResponse.text()
        throw new Error(`Assets object types API error (${newResponse.status}): ${error}`)
    }

    const newData: RawObjectType[] = await newResponse.json()
    return newData.map((ot) => ({
        id: ot.id,
        name: ot.name,
        description: ot.description || '',
        objectCount: ot.objectCount || 0,
        iconUrl: ot.icon?.url48 || '',
    }))
}

interface RawObjectEntry {
    id: number
    label: string
    objectKey: string
    objectType: { name: string }
    created: string
    updated: string
    avatar?: { url48?: string }
    attributes: {
        objectTypeAttribute: { name: string }
        objectAttributeValues: { displayValue: string }[]
    }[]
}

interface RawObjectListResponse {
    objectEntries: RawObjectEntry[]
    totalFilterCount: number
    startIndex: number
    toIndex: number
    pageSize: number
}

export async function listObjects(
    userId: string,
    objectTypeId: string,
    page = 1,
): Promise<{ objects: InsightObject[]; total: number; page: number; pageSize: number }> {
    const { accessToken, cloudId } = await getValidAccessToken(userId)

    // Try legacy API first
    const legacyUrl = `https://api.atlassian.com/ex/jira/${cloudId}/rest/assets/1.0/objecttype/${objectTypeId}/objects?page=${page}&resultsPerPage=25`
    const legacyResponse = await fetch(legacyUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })

    if (legacyResponse.ok) {
        const data: RawObjectListResponse = await legacyResponse.json()
        return {
            objects: (data.objectEntries || []).map(mapRawObject),
            total: data.totalFilterCount,
            page,
            pageSize: data.pageSize || 25,
        }
    }

    // Fallback to newer workspace-based AQL API
    const workspaceId = await getAssetsWorkspaceId(accessToken, cloudId)
    const newUrl = `https://api.atlassian.com/jsm/assets/workspace/${workspaceId}/v1/object/aql`
    const newResponse = await fetch(newUrl, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            qlQuery: `objectTypeId = ${objectTypeId}`,
            page,
            resultsPerPage: 25,
        }),
    })

    if (!newResponse.ok) {
        const error = await newResponse.text()
        throw new Error(`Assets objects API error (${newResponse.status}): ${error}`)
    }

    const newData: RawObjectListResponse = await newResponse.json()
    return {
        objects: (newData.objectEntries || []).map(mapRawObject),
        total: newData.totalFilterCount,
        page,
        pageSize: newData.pageSize || 25,
    }
}

function mapRawObject(entry: RawObjectEntry): InsightObject {
    return {
        id: entry.id,
        label: entry.label || '',
        objectKey: entry.objectKey || '',
        objectTypeName: entry.objectType?.name || '',
        created: entry.created || '',
        updated: entry.updated || '',
        attributes: (entry.attributes || [])
            .filter((a) => a.objectAttributeValues?.length > 0)
            .slice(0, 5) // Limit to first 5 attributes for display
            .map((a) => ({
                name: a.objectTypeAttribute?.name || '',
                value: a.objectAttributeValues.map((v) => v.displayValue).join(', '),
            })),
    }
}
