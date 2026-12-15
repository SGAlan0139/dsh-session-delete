/**
 * Host half of session-delete: permanently removes one stored Session log.
 *
 * The Session persistence seam has no deletion API (its JSONL backend keeps
 * every log under the deployment root until removed externally), so this
 * plugin owns the removal itself:
 *
 * 1. the Session must exist as a materialized log and must not be attached to
 *    a live Session — an open log is refused instead of being unlinked under
 *    its writer;
 * 2. the resolved artifact directory must look exactly like one Session
 *    directory from the backend's documented layout, so a surprising path or a
 *    shared directory is refused rather than recursively removed;
 * 3. workspace accounting, the archive set, and the pin set are reconciled
 *    before the files go, so no grouping surface keeps referencing the id;
 * 4. the Session directory (every format generation plus the lock file) is
 *    removed.
 *
 * The browser action reaches this through one authenticated POST route,
 * behind the composition's connection trust fence.
 */
import { readdir, rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

/** Cordis plugin name. */
export const name = 'session-delete'

/** The route carrier, the trust fence, and the Session storage seam. */
export const inject = ['webServer', 'connection', 'sessionPersistence']

/** POST route receiving `{ sessionId }`; exact match outranks the `/api` bridge prefix. */
export const DELETE_ROUTE_PATH = '/api/session-delete/delete'

/** Session ids are opaque slugs; anything with a separator or traversal is rejected. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/

/** The only entries a Session-owned directory may contain. */
const SESSION_ARTIFACT = /^(?:session(?:\.v\d+)?\.jsonl(?:\.zstd)?|session\.lock)$/

/** The readable project directory above a Session directory. */
const PROJECT_DIR = /^(?:--.*--|_no-cwd)$/

/** Delete-route bodies are one tiny JSON object; anything larger is hostile. */
const MAX_BODY_BYTES = 64 * 1024

/** One refusal with the HTTP status the client should see. */
class DeleteRefused extends Error {
  /**
   * @param status - HTTP status for the refusal.
   * @param code - stable, machine-readable refusal code.
   * @param message - operator-facing English explanation.
   */
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * Write one JSON response.
 * @param res - HTTP response.
 * @param status - HTTP status.
 * @param payload - JSON-serializable body.
 */
function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/**
 * Collect a bounded request body as UTF-8 text.
 * @param req - HTTP request.
 * @returns the body, or null when it exceeds the ceiling (the stream is drained).
 */
async function readBoundedBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

/**
 * Remove one stored Session after checking every guard.
 * @param ctx - Host plugin context.
 * @param sessionId - Session to remove.
 * @returns the removal receipt.
 */
async function removeStoredSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) {
    throw new DeleteRefused(400, 'invalid-session', `not a Session id: ${String(sessionId)}`)
  }

  const sessions = ctx.get('sessions')
  if (sessions?.get?.(sessionId) !== undefined) {
    throw new DeleteRefused(
      409,
      'session-open',
      `session '${sessionId}' is attached to a live Session; switch away or close it first`,
    )
  }

  const snapshot = await ctx.sessionPersistence.stat(sessionId)
  const location = snapshot?.location
  if (location === undefined || location.kind !== 'jsonl') {
    throw new DeleteRefused(404, 'not-stored', `session '${sessionId}' has no stored log to delete`)
  }

  const directory = dirname(location.path)
  if (basename(directory) !== sessionId || !PROJECT_DIR.test(basename(dirname(directory)))) {
    throw new DeleteRefused(
      409,
      'unsafe-layout',
      `resolved log '${location.path}' is not inside one Session directory of the expected layout`,
    )
  }

  const entries = await readdir(directory)
  const unexpected = entries.filter(entry => !SESSION_ARTIFACT.test(entry))
  if (unexpected.length > 0) {
    throw new DeleteRefused(
      409,
      'unsafe-layout',
      `Session directory '${directory}' contains unexpected entries: ${unexpected.join(', ')}`,
    )
  }

  const registry = ctx.get('workspaceRegistry')
  if (registry !== undefined) {
    for (const workspace of registry.list()) {
      if (workspace.sessionIds.includes(sessionId)) await workspace.detachSession(sessionId)
    }
    await registry.unarchiveSession(sessionId)
    await registry.unpinSession(sessionId)
  }

  await rm(directory, { recursive: true, force: true })
  return { ok: true, sessionId, removed: entries.length, path: directory }
}

/**
 * Register the delete route.
 * @param ctx - Host plugin context.
 */
export function apply(ctx) {
  /**
   * Answer an untrusted or unauthenticated request.
   * @param req - HTTP request.
   * @param res - HTTP response.
   * @returns true when the request was rejected.
   */
  const rejected = (req, res) => {
    const rejection = ctx.connection.requestRejection(req)
    if (rejection === undefined) return false
    res.statusCode = rejection
    res.end()
    return true
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DELETE_ROUTE_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
        return
      }

      let text
      try {
        text = await readBoundedBody(req)
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'request body unreadable' })
        return
      }
      if (text === null) {
        sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
        return
      }

      let sessionId
      try {
        const body = JSON.parse(text)
        sessionId = body !== null && typeof body === 'object' ? body.sessionId : undefined
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'request body must be JSON' })
        return
      }

      try {
        sendJson(res, 200, await removeStoredSession(ctx, sessionId))
      } catch (error) {
        if (error instanceof DeleteRefused) {
          sendJson(res, error.status, { code: error.code, message: error.message })
          return
        }
        ctx.logger.warn(`session-delete: removing '${String(sessionId)}' failed: ${String(error)}`)
        sendJson(res, 500, {
          code: 'delete-failed',
          message: error instanceof Error ? error.message : String(error),
        })
      }
    },
  }), `session-delete: POST ${DELETE_ROUTE_PATH}`)
}
