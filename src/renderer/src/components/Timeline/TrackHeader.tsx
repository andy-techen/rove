import { DragEvent } from 'react'
import { t } from '@shared/copy'
import { TRACK_NAME_MAX_LENGTH, TrackRole } from '../../state/song/project'
import { SelectMode, selectMode } from '../../state/editing/trackSelection'
import { useShortcuts } from '../../state/commands/shortcuts'
import { IconButton } from '../ui/IconButton'
import { NameField } from '../ui/NameField'
import { RecordButton } from '../ui/RecordButton'
import { Tooltip } from '../ui/Tooltip'

interface Props {
  name: string
  detail: string
  role: TrackRole
  recording: boolean
  /** Its place among the lanes, from 1 at the top: ⌘ and this number selects it. */
  place: number
  /** Some other track is recording, or recording isn't possible right now. */
  recordDisabled: boolean
  /** Shown as the record button's tooltip when it's disabled; explains why. */
  recordDisabledReason?: string
  selected: boolean
  /** Recording, or the song is busy: tracks stay put. */
  onSelect(mode: SelectMode): void
  onContextMenu(): void
  onRecord(): void
  onStop(): void
  /** Drops the take in progress and starts it again from where it began. */
  onRestart(): void
  /** Starts a new clip at the playhead; the take carries on. */
  onCut(): void
  /** Whether the track can be dragged to a new place right now. */
  draggable: boolean
  onDragStart(e: DragEvent<HTMLDivElement>): void
  onDragEnd(): void
  /** The name is being edited in place. */
  renaming: boolean
  onStartRename(): void
  onRename(name: string): void
  onRenameDone(): void
}

/**
 * Left side of a lane: the track's name (click to select, double-click to rename, drag to
 * move) and its record button.
 */
export function TrackHeader({
  name,
  detail,
  role,
  recording,
  place,
  recordDisabled,
  recordDisabledReason,
  selected,
  onSelect,
  onContextMenu,
  onRecord,
  onStop,
  onRestart,
  onCut,
  draggable,
  onDragStart,
  onDragEnd,
  renaming,
  onStartRename,
  onRename,
  onRenameDone
}: Props): React.JSX.Element {
  const shortcuts = useShortcuts()
  return (
    <div
      className="lane-header track-header"
      draggable={draggable && !renaming}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => {
        e.preventDefault()
        onContextMenu()
      }}
    >
      {renaming ? (
        <NameField
          className="lane-name-input"
          label={t('track.nameLabel')}
          initial={name}
          maxLength={TRACK_NAME_MAX_LENGTH}
          onSave={onRename}
          onDone={onRenameDone}
        />
      ) : (
        <Tooltip
          text={shortcuts.trackLabel(
            // A music file's name is often cut off in the lane; this is where it's read whole.
            role === 'vocal'
              ? t('track.select', { name })
              : t('track.selectMusic', { name, detail }),
            place
          )}
        >
          <button
            type="button"
            className="lane-title"
            onClick={(e) => onSelect(selectMode(e))}
            onDoubleClick={onStartRename}
            aria-pressed={selected}
          >
            <span className="lane-name">{name}</span>
            <span className="lane-detail">{detail}</span>
          </button>
        </Tooltip>
      )}
      {recording && (
        <IconButton
          icon="split"
          label={t('track.cut', { name })}
          title={shortcuts.label(t('transport.cutTake'), 'split')}
          onClick={onCut}
        />
      )}
      {recording && (
        <IconButton
          icon="retake"
          label={t('track.restart', { name })}
          title={shortcuts.label(t('track.restartTitle'), 'restartTake')}
          onClick={onRestart}
        />
      )}
      <RecordButton
        recording={recording}
        label={recording ? t('track.stop', { name }) : t('track.record', { name })}
        title={
          recordDisabled && !recording
            ? recordDisabledReason
            : shortcuts.label(recording ? t('track.stopTitle') : t('track.recordTitle'), 'record')
        }
        disabled={!recording && recordDisabled}
        onClick={recording ? onStop : onRecord}
      />
    </div>
  )
}
