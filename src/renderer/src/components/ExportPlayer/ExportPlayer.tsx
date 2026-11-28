import { SyntheticEvent, useRef, useState } from 'react'
import { t } from '@shared/copy'
import { ExportFormat, ExportRef, exportMediaUrl } from '@shared/exportFormats'
import { formatDuration } from '../../state/ui/format'
import { IconButton } from '../ui/IconButton'
import { Slider } from '../ui/Slider'
import './ExportPlayer.css'

interface Props {
  export: ExportRef
  format: ExportFormat
  /** The song's name, for the controls' accessible names. */
  name: string
}

/** One export plays at a time: starting one pauses any other on screen. */
function pauseOthers(e: SyntheticEvent<HTMLMediaElement>): void {
  document.querySelectorAll('audio, video').forEach((media) => {
    if (media !== e.currentTarget) (media as HTMLMediaElement).pause()
  })
}

/** An export, playing in place: a video with its own controls, or a small audio player. */
export function ExportPlayer({ export: ref, format, name }: Props): React.JSX.Element {
  const src = exportMediaUrl(ref)
  if (format !== 'mp4') return <AudioPlayer src={src} name={name} />
  return (
    // Shows its first frame as the poster; the picture is the video's own.
    <video
      className="export-player-video"
      src={src}
      controls
      preload="metadata"
      aria-label={name}
      onPlay={pauseOthers}
    />
  )
}

function AudioPlayer({ src, name }: { src: string; name: string }): React.JSX.Element {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  return (
    <div className="export-player-audio">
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
      <IconButton
        icon={playing ? 'pause' : 'play'}
        iconSize="secondary"
        className="export-player-play"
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
  )
}
