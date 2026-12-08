import { useEffect, useRef, useState } from 'react'
import { t } from '@shared/copy'
import type { SongKey } from '../../audio/pitch/key'
import { backupLeadFor, withNewBackup } from '../../state/song/newBackup'
import { Project, Track, withNewTrack } from '../../state/song/project'
import type { Song } from '../../state/song/useSong'
import { showSnack } from '../../state/ui/snackbar'
import type { BackupChoice } from '../Timeline'
import type { SongSelection } from './useSongSelection'

interface Options {
  song: Song
  canEdit: boolean
  selection: SongSelection
  songKey: SongKey | null
  /** Renders what `project` plays, so a new backup sounds right the moment it's shown. */
  prepare(project: Project): Promise<unknown>
}

export interface Backups {
  /** The lead the picker is open for, if it is. */
  picking: Track | null
  /** The backup Rove is making for the picker, before its lane is added. */
  making: BackupChoice | null
  hasKey: boolean
  /** Opens the picker for the selected lead; with no singing to back up, adds a lane to sing on. */
  add(): void
  pick(choice: BackupChoice): void
  close(): void
}

/** Adding backups to a lead. */
export function useBackups({ song, canEdit, selection, songKey, prepare }: Options): Backups {
  const [leadId, setLeadId] = useState<string | null>(null)
  const [making, setMaking] = useState<BackupChoice | null>(null)
  // Closing the picker or picking again drops a backup Rove is still making.
  const attempt = useRef(0)
  // The song as it is when the backup is ready, so edits made meanwhile are kept.
  const latest = useRef(song)
  useEffect(() => {
    latest.current = song
  })
  const open = song.song
  const picking = open?.data.tracks.find((t) => t.id === leadId) ?? null

  const stop = (): void => {
    attempt.current++
    setLeadId(null)
    setMaking(null)
  }

  const singOne = (): void => {
    if (!open) return
    const { project, track } = withNewTrack(open.data, 'vocal', { part: 'harmony' })
    song.edit(project)
    selection.selectOnlyTrack(track.id)
  }

  return {
    picking,
    making,
    hasKey: songKey !== null,
    add: () => {
      if (!canEdit || !open) return
      const lead = backupLeadFor(open.data, selection.selectedTrackId)
      if (lead) setLeadId(lead.id)
      else singOne()
    },
    pick: (choice) => {
      if (!canEdit || !open || !picking || choice === 'sing') {
        stop()
        if (choice === 'sing') singOne()
        return
      }
      const lead = picking.id
      const mine = ++attempt.current
      setMaking(choice)
      prepare(withNewBackup(open.data, lead, choice, song.audio).project)
        .then(() => {
          const now = latest.current
          if (attempt.current !== mine || !now.song) return
          const made = withNewBackup(now.song.data, lead, choice, now.audio)
          // A guide is for singing along to, so a lane to sing it on comes with it.
          const { project, track } =
            choice === 'same' ? made : withNewTrack(made.project, 'vocal', { part: 'harmony' })
          now.edit(project)
          selection.selectOnlyTrack(track.id)
          stop()
          showSnack(t(choice === 'same' ? 'backup.added' : 'backup.guideAdded'), 'done')
        })
        .catch(() => {
          if (attempt.current !== mine) return
          stop()
          showSnack(t('backup.failed'), 'problem')
        })
    },
    close: stop
  }
}
