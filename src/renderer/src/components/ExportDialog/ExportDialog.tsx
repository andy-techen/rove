import { useState } from 'react'
import { t } from '@shared/copy'
import { EXPORT_FORMATS, ExportFormat } from '@shared/exportFormats'
import { ExportLoudness } from '../../audio/export/exportMix'
import { DEFAULT_LYRICS_STYLE, VideoOptions } from '../../audio/export/videoFrame'
import { SongLyrics } from '../../state/lyrics/lyrics'
import { ExportOptions, ExportState } from '../../state/song/useExport'
import { useExportPrefs } from '../../state/song/useExportPrefs'
import { startingFont } from '../../audio/export/videoFonts'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { HelpTip } from '../ui/HelpTip'
import { IconButton } from '../ui/IconButton'
import { VideoPicture } from './VideoPicture'
import { ExportStatus } from './ExportStatus'
import './ExportDialog.css'

const LOUDNESS: ExportLoudness[] = ['streaming', 'asMixed']
// Besides the mix, the whole song can go out as a Rove project file.
type ExportChoice = ExportFormat | 'project'
// A video starts plain: the warmest background, no words and no lyrics, until the singer adds them.
const DEFAULT_VIDEO: VideoOptions = {
  background: { kind: 'blank', id: 'goldenHour' },
  texts: [],
  lyrics: false,
  lyricsStyle: DEFAULT_LYRICS_STYLE
}

interface Props {
  state: ExportState
  /** The song's lyrics, which a video can show as they're sung. */
  lyrics: SongLyrics | null
  onStart(options: ExportOptions): void
  /** Opens the Songbook on everything exported so far. */
  onShowExports(): void
  /** Saves the whole song as one .rove project file, when that's the format chosen. */
  onExportProject(): void
  /** Forgets the last export, so changed options can be exported again. */
  onReset(): void
  onClose(): void
}

/** Choose a format and loudness, then export the song's mix to a file. */
export function ExportDialog({
  state,
  lyrics,
  onStart,
  onShowExports,
  onExportProject,
  onReset,
  onClose
}: Props): React.JSX.Element {
  const [format, setFormatState] = useState<ExportChoice>('wav')
  const [loudness, setLoudnessState] = useState<ExportLoudness>('streaming')
  const { prefs } = useExportPrefs()
  const [video, setVideoState] = useState<VideoOptions>(() => ({
    ...DEFAULT_VIDEO,
    lyricsStyle: { ...DEFAULT_VIDEO.lyricsStyle, font: startingFont(prefs.font) }
  }))
  const working = state.status === 'working'
  // A finished (or failed) export belongs to the options it ran with: changing one
  // brings Export back for the new choice.
  const changing =
    <T,>(set: (value: T) => void) =>
    (value: T): void => {
      if (state.status === 'done' || state.status === 'failed') onReset()
      set(value)
    }
  const setFormat = changing(setFormatState)
  const setLoudness = changing(setLoudnessState)
  const setVideo = changing(setVideoState)

  return (
    <Dialog
      title={t('export.title')}
      closeLabel={t('export.cancel')}
      onClose={onClose}
      sizeKey="export"
      className="export-dialog"
    >
      <fieldset className="export-choice" disabled={working}>
        <legend>{t('export.format')}</legend>
        {EXPORT_FORMATS.map((f) => (
          <label key={f} className="export-option">
            <input
              type="radio"
              name="export-format"
              checked={format === f}
              onChange={() => setFormat(f)}
            />
            <span className="export-option-name">{t(`export.formats.${f}`)}</span>
            <span className="export-option-hint">{t(`export.formatHints.${f}`)}</span>
          </label>
        ))}
        <label className="export-option">
          <input
            type="radio"
            name="export-format"
            checked={format === 'project'}
            onChange={() => setFormat('project')}
          />
          <span className="export-option-name">{t('songFile.formatName')}</span>
          <span className="export-option-hint">{t('songFile.formatHint')}</span>
        </label>
      </fieldset>

      {format === 'mp4' && (
        <fieldset className="export-choice" disabled={working}>
          <legend>{t('export.video.picture')}</legend>
          <VideoPicture value={video} onChange={setVideo} lyrics={lyrics} />
        </fieldset>
      )}

      {format !== 'project' && (
        <fieldset className="export-choice" disabled={working}>
          <legend>
            {t('export.loudness')}{' '}
            <HelpTip
              items={LOUDNESS.map((l) => ({
                term: t(`export.loudnessOptions.${l}`),
                text: t(`export.loudnessHelp.${l}`)
              }))}
            />
          </legend>
          {LOUDNESS.map((l) => (
            <label key={l} className="export-option">
              <input
                type="radio"
                name="export-loudness"
                checked={loudness === l}
                onChange={() => setLoudness(l)}
              />
              <span className="export-option-name">{t(`export.loudnessOptions.${l}`)}</span>
            </label>
          ))}
        </fieldset>
      )}

      <ExportStatus
        state={state}
        actions={
          state.status === 'done' && (
            <>
              <IconButton
                icon="share"
                iconSize="secondary"
                label={t('export.share')}
                onClick={() => void window.api.exports.share(state.id)}
              />
              <IconButton
                icon="folder"
                iconSize="secondary"
                label={t('export.reveal')}
                onClick={() => void window.api.exports.reveal(state.id)}
              />
            </>
          )
        }
      />

      <DialogActions>
        {state.status === 'done' ? (
          <>
            <Button variant="quiet" className="export-see-all" onClick={onShowExports}>
              {t('export.seeAll')}
            </Button>
            <Button onClick={onClose}>{t('export.close')}</Button>
          </>
        ) : (
          <>
            <Button variant="quiet" onClick={onClose}>
              {t('export.cancel')}
            </Button>
            <Button
              disabled={working}
              onClick={() =>
                format === 'project'
                  ? onExportProject()
                  : onStart(format === 'mp4' ? { format, loudness, video } : { format, loudness })
              }
            >
              {t('export.start')}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
