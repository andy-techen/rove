import { SyntheticEvent, useRef, useState } from 'react'
import { t } from '@shared/copy'
import { ExportFormat, exportMediaUrl } from '@shared/exportFormats'
import { formatDuration } from '../../state/ui/format'
import { Icon } from '../ui/Icon'
import { Dialog } from '../ui/Dialog'
import { IconButton } from '../ui/IconButton'
import { Slider } from '../ui/Slider'
import './ExportPlayer.css'

interface Props {
  path: string
  format: ExportFormat
  /** The export's name, for the controls' accessible names. */
  name: string
}

// Chromium's ⋯ menu (download, speed, picture in picture, full screen) has nothing a
// singer needs here; with every item off, the menu goes too.
const PLAIN_CONTROLS = {
  controls: true,
  controlsList: 'nodownload noplaybackrate nofullscreen noremoteplayback',
  disablePictureInPicture: true,
  disableRemotePlayback: true
} as const

/** One export plays at a time: starting one pauses any other on screen. */
function pauseOthers(e: SyntheticEvent<HTMLMediaElement>): void {
  document.querySelectorAll('audio, video').forEach((media) => {
    if (media !== e.currentTarget) (media as HTMLMediaElement).pause()
  })
}

/**
 * An export, playing in place on a tall tile. Videos and audio share the shape, so the
 * library lines up; each says which it is, and audio shows a note, never a picture.
 */
export function ExportPlayer({ path, format, name }: Props): React.JSX.Element {
  const src = exportMediaUrl(path)
  return format === 'mp4' ? (
    <VideoTile src={src} name={name} />
  ) : (
    <AudioTile src={src} name={name} format={format} />
  )
}

function VideoTile({ src, name }: { src: string; name: string }): React.JSX.Element {
  const video = useRef<HTMLVideoElement>(null)
  const [large, setLarge] = useState(false)
  return (
    <div className="export-player-tile">
      {/* Shows its first frame as the poster; the picture is the video's own. */}
      <video
        ref={video}
        className="export-player-video"
        src={src}
        {...PLAIN_CONTROLS}
        preload="metadata"
        aria-label={name}
        onPlay={pauseOthers}
      />
      <span className="export-player-kind raised">{t('exports.kindVideo')}</span>
      {/* Room to watch it properly, in a dialog that resizes, rather than the whole screen. */}
      <IconButton
        icon="expand"
        iconSize="secondary"
        className="export-player-enlarge raised"
        label={t('exports.enlarge')}
        onClick={() => {
          video.current?.pause()
          setLarge(true)
        }}
      />
      {large && (
        <Dialog
          title={name}
          closeLabel={t('exports.closeLarge')}
          sizeKey="exportVideo"
          className="export-player-large"
          fill
          onClose={() => setLarge(false)}
        >
          <video className="export-player-large-video" src={src} {...PLAIN_CONTROLS} autoPlay />
        </Dialog>
      )}
    </div>
  )
}

interface AudioProps {
  src: string
  name: string
  format: ExportFormat
}

function AudioTile({ src, name, format }: AudioProps): React.JSX.Element {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  return (
    <div className="export-player-tile export-player-cover">
      <span className="export-player-kind raised">
        {t('exports.kindAudio', { format: t(`export.formats.${format}`) })}
      </span>
      <span className="export-player-note">
        <Icon name="note" />
      </span>
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={(e) => {
          pauseOthers(e)
          setPlaying(true)
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />
      <div className="export-player-audio">
        <IconButton
          icon={playing ? 'pause' : 'play'}
          iconSize="secondary"
          label={t(playing ? 'exports.pause' : 'exports.play', { name })}
          onClick={() => (playing ? audio.current?.pause() : void audio.current?.play())}
        />
        <Slider
          className="export-player-seek"
          label={t('exports.seek', { name })}
          valueText={formatDuration(position)}
          min={0}
          max={duration || 1}
          value={position}
          onChange={(at) => {
            if (audio.current) audio.current.currentTime = at
            setPosition(at)
          }}
        />
        <span className="export-player-time">{formatDuration(duration - position)}</span>
      </div>
    </div>
  )
}
