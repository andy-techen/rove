import type { BackupVoice } from '../../../audio/backup/backupVoice'
import { MIN_CLIP_SEC, TIME_PRECISION } from './constants'
import { withNewTrack } from './tracks'
import type { Clip, MadeBackup, Project, Span, Track } from './types'

const tidy = (sec: number): number => Math.round(sec * TIME_PRECISION) / TIME_PRECISION

/** Spans sorted and merged where they overlap or touch. */
function merged(spans: Span[]): Span[] {
  const out: Span[] = []
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1)
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end)
    else if (s.end > s.start) out.push({ ...s })
  }
  return out
}

const union = (a: Span[], b: Span[]): Span[] => merged([...a, ...b])

/** What's left of `from` once `minus` is taken out. */
function without(from: Span[], minus: Span[]): Span[] {
  const cuts = merged(minus)
  return merged(from).flatMap((span) => {
    const left: Span[] = []
    let start = span.start
    for (const cut of cuts) {
      if (cut.end <= start || cut.start >= span.end) continue
      if (cut.start > start) left.push({ start, end: cut.start })
      start = Math.max(start, cut.end)
    }
    if (start < span.end) left.push({ start, end: span.end })
    return left.map((s) => ({ start: tidy(s.start), end: tidy(s.end) }))
  })
}

const covered = (clips: Clip[]): Span[] =>
  merged(clips.map((c) => ({ start: c.start, end: c.start + c.duration })))

/** The lead's clips where the backup is on, each cut to the stretches it plays. */
function clipsFrom(backupId: string, lead: Track, off: Span[]): Clip[] {
  return lead.clips.flatMap((clip) =>
    without([{ start: clip.start, end: clip.start + clip.duration }], off)
      .filter((s) => s.end - s.start >= MIN_CLIP_SEC)
      .map((s): Clip => {
        const piece: Clip = {
          id: `${backupId}:${clip.id}:${s.start}`,
          file: clip.file,
          start: s.start,
          offset: tidy(clip.offset + s.start - clip.start),
          duration: tidy(s.end - s.start)
        }
        if (clip.gain !== undefined) piece.gain = clip.gain
        if (clip.fadeIn && s.start === clip.start) piece.fadeIn = clip.fadeIn
        if (clip.fadeOut && s.end === tidy(clip.start + clip.duration)) piece.fadeOut = clip.fadeOut
        return piece
      })
  )
}

/** A backup with its clips made again from its lead and where it's off. */
function remade(backup: Track, lead: Track, off: Span[]): Track {
  if (!backup.made) return backup
  const clips = clipsFrom(backup.id, lead, off)
  const made: MadeBackup = { ...backup.made, off }
  if (!off.length) delete made.off
  const same =
    JSON.stringify(clips) === JSON.stringify(backup.clips) &&
    JSON.stringify(made) === JSON.stringify(backup.made)
  return same ? backup : { ...backup, made, clips }
}

/**
 * Adds a backup Rove sings from `leadId`'s singing, in the lane just under the lead and
 * its other backups, off wherever `off` says. Each new backup of a lead sits on the other
 * side from the last.
 */
export function withBackup(
  project: Project,
  leadId: string,
  voice: BackupVoice,
  name: string,
  off: Span[] = []
): { project: Project; track: Track } {
  const lead = project.tracks.find((t) => t.id === leadId)
  if (lead?.role !== 'vocal') throw new Error(`No vocal track ${leadId}`)
  const backups = project.tracks.filter((t) => t.made?.of === leadId)
  const added = withNewTrack(project, 'vocal', { part: 'harmony' })
  const variant = backups.filter((t) => t.made?.voice === voice).length
  const track = remade(
    { ...added.track, name, made: { of: leadId, voice, variant } },
    lead,
    merged(off)
  )
  const rest = project.tracks
  const after = rest.indexOf(backups.at(-1) ?? lead) + 1
  return {
    project: { ...project, tracks: [...rest.slice(0, after), track, ...rest.slice(after)] },
    track
  }
}

/** Turns a backup on (or off) across `span`, whatever its lead sings there. */
export function withBackupSpan(
  project: Project,
  backupId: string,
  span: Span,
  on: boolean
): Project {
  return {
    ...project,
    tracks: project.tracks.map((t) => {
      const lead = t.id === backupId && project.tracks.find((l) => l.id === t.made?.of)
      if (!lead || !t.made) return t
      const off = t.made.off ?? []
      return remade(t, lead, on ? without(off, [span]) : union(off, [span]))
    })
  }
}

/**
 * Keeps every made backup following its lead after an edit from `before` to `after`.
 * An edit to a backup's own clips (deleting or trimming one) turns off what it took away
 * and back on what it brought back; anything else just plays what the lead plays now.
 */
export function withBackupsInStep(before: Project, after: Project): Project {
  if (!after.tracks.some((t) => t.made)) return after
  const tracks = after.tracks.map((t) => {
    const lead = t.made && after.tracks.find((l) => l.id === t.made?.of)
    if (!lead || !t.made) return t
    const was = before.tracks.find((b) => b.id === t.id)
    let off = t.made.off ?? []
    if (was && was.clips !== t.clips) {
      const gone = without(covered(was.clips), covered(t.clips))
      const back = without(covered(t.clips), covered(was.clips))
      off = without(union(off, gone), back)
    }
    return remade(t, lead, off)
  })
  return tracks.every((t, i) => t === after.tracks[i]) ? after : { ...after, tracks }
}
