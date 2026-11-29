import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * How many bytes the files under a folder take. Links aren't followed, so a link to a
 * big folder elsewhere isn't counted; a folder that's missing or can't be read is 0.
 */
export async function folderSize(dir: string): Promise<number> {
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  const sizes = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return folderSize(full)
      if (!entry.isFile()) return 0
      return fs.stat(full).then(
        (s) => s.size,
        () => 0
      )
    })
  )
  return sizes.reduce((sum, size) => sum + size, 0)
}
