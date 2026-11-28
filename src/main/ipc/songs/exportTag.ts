import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

// Each export carries a hidden "where from" tag naming it, the same one macOS gives a
// download. Spotlight indexes it, so a file moved or renamed in Finder can be found again.
const ATTRIBUTE = 'com.apple.metadata:kMDItemWhereFroms'
const tagOf = (id: string): string => `rove-export:${id}`
// Spotlight answers in well under a second; anything slower has hung.
const TIMEOUT_MS = 3000

const run = promisify(execFile)

/** A binary property list holding one string, as the attribute must be. */
function binaryPlist(text: string): Promise<Buffer> {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><array><string>' +
    `${text}</string></array></plist>`
  return new Promise((resolve, reject) => {
    const child = spawn('plutil', ['-convert', 'binary1', '-o', '-', '-'])
    const out: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk))
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(code)))
    child.stdin.end(xml)
  })
}

/** Tags an export so it can be found after a move. Best effort: untagged still works. */
export async function tagExport(file: string, id: string): Promise<void> {
  if (process.platform !== 'darwin') return
  try {
    const plist = await binaryPlist(tagOf(id))
    await run('xattr', ['-wx', ATTRIBUTE, plist.toString('hex'), file], { timeout: TIMEOUT_MS })
  } catch {
    // Spotlight just can't follow this one if it moves.
  }
}

/** Where Spotlight says the export tagged with `id` is now, or null. */
export async function findTagged(id: string): Promise<string | null> {
  if (process.platform !== 'darwin') return null
  try {
    // Ids are ones Rove made (UUIDs), so nothing needs escaping in the query.
    const { stdout } = await run('mdfind', [`kMDItemWhereFroms == "${tagOf(id)}"`], {
      timeout: TIMEOUT_MS
    })
    return stdout.split('\n').find((line) => line.trim()) ?? null
  } catch {
    return null
  }
}
