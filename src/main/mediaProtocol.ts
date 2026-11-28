import { protocol } from 'electron'
import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { MEDIA_SCHEME } from '@shared/exportFormats'

const CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
}

interface ByteRange {
  start: number
  end: number
  /** Whether the request asked for part of the file (206) rather than all of it. */
  partial: boolean
}

/**
 * The bytes a Range header asks for, inclusive, or null when it can't be served. Video
 * seeks by asking for ranges; one range is all a media element ever asks for.
 */
export function byteRange(header: string | null, size: number): ByteRange | null {
  if (!header) return { start: 0, end: size - 1, partial: false }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (!match[1] && !match[2])) return null
  const [start, end] = match[1]
    ? [Number(match[1]), match[2] ? Math.min(Number(match[2]), size - 1) : size - 1]
    : [Math.max(size - Number(match[2]), 0), size - 1]
  return start <= end && start < size ? { start, end, partial: true } : null
}

/** Must run before the app is ready, with the app's own scheme. */
export const MEDIA_SCHEME_PRIVILEGES = {
  scheme: MEDIA_SCHEME,
  privileges: { standard: true, secure: true, stream: true }
}

/**
 * Streams export files to the window. `resolve` turns a request's URL into the one file
 * it may have, or throws; anything refused is a 404. The app page is cross-origin
 * isolated, so each response says it may be embedded from another origin.
 */
export function serveMedia(resolve: (url: URL) => Promise<string>): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    let file: string
    let size: number
    try {
      file = await resolve(new URL(request.url))
      size = (await fs.stat(file)).size
    } catch {
      return new Response(null, { status: 404 })
    }
    if (!size) return new Response(null, { status: 200 })
    const range = byteRange(request.headers.get('Range'), size)
    if (!range) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    const { start, end, partial } = range
    const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
    return new Response(body, {
      status: partial ? 206 : 200,
      headers: {
        'Content-Type':
          CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': String(end - start + 1),
        'Accept-Ranges': 'bytes',
        ...(partial && { 'Content-Range': `bytes ${start}-${end}/${size}` }),
        'Cross-Origin-Resource-Policy': 'cross-origin'
      }
    })
  })
}
