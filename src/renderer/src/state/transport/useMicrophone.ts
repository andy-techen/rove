import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@shared/copy'
import {
  closeInput,
  getAudioContext,
  listDevices,
  openInput,
  setOutputDevice
} from '../../audio/engine/engine'
import {
  HearSelfOff,
  SAVED_OUTPUT_KEY,
  currentOutput,
  hearSelfStartsOff,
  loadHearSelf,
  loadLearnedLatency,
  loadSavedDeviceId,
  pickDevice,
  playsOutLoud,
  saveDeviceId,
  saveHearSelf,
  saveLearnedLatency,
  setupKey,
  setupKind
} from '../../audio/engine/devices'
import { estimatedLatency, learnLatency } from '../../audio/engine/latency'
import { useMicInput } from '../../audio/engine/useMicInput'

export type MicAccess = 'requesting' | 'granted' | 'denied'

export interface Microphone {
  access: MicAccess
  devices: MediaDeviceInfo[]
  deviceId: string | null
  deviceLabel: string
  source: MediaStreamAudioSourceNode | null
  inputError: string | null
  /**
   * The delay to remove from new takes: what the system reports, plus what lined-up
   * takes taught Rove about this mic and output.
   */
  latencySec: number
  /**
   * True when sound plays into the room (speakers), so hearing the mic back would
   * feed back; false with headphones.
   */
  outLoud: boolean
  /**
   * Whether Rove plays the mic back while recording. Never through speakers; off by
   * default when the mic plays the singer back itself; otherwise the singer's choice.
   */
  hearSelf: boolean
  /**
   * Why hearing yourself starts off on this setup: headphones plugged into the mic,
   * which plays the singer back itself, or Bluetooth, which plays it back late.
   */
  hearSelfOff: HearSelfOff | null
  setHearSelf(on: boolean): void
  /** True when the singer has paused listening; the mic stream is released until resumed. */
  paused: boolean
  chooseDevice(deviceId: string): void
  /** Where Rove's sound plays: speakers or headphones. */
  outputs: MediaDeviceInfo[]
  outputId: string | null
  chooseOutput(deviceId: string): void
  retryAccess(): Promise<void>
  setPaused(paused: boolean): void
  /** A take on this setup was lined up by `bySec`; later takes are shifted by it too. */
  learnLatency(bySec: number): void
}

/** Microphone permission, device choice, the live input, and its delay. */
export function useMicrophone(): Microphone {
  const [access, setAccess] = useState<MicAccess>('requesting')
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  const [outputId, setOutputId] = useState<string | null>(null)
  const output = currentOutput(outputs, outputId)
  const outLoud = playsOutLoud(output)
  // Passing null closes the input: that's how "pause" releases the mic stream
  // without changing the chosen device or asking for access again.
  const activeDeviceId = access === 'granted' && !paused ? deviceId : null
  const { source, error: inputError, latencySec: inputLatencySec } = useMicInput(activeDeviceId)
  const setup = deviceId === null ? null : setupKey(deviceId, output)
  const [learned, setLearned] = useState<{ setup: string | null; sec: number }>({
    setup: null,
    sec: 0
  })
  // Each mic and output pair keeps its own.
  const stored = setup ? loadLearnedLatency(setup) : 0
  const learnedSec = learned.setup === setup ? learned.sec : stored
  const hearSelfOff = hearSelfStartsOff(devices, deviceId, output)
  const [hearSelfChoice, setHearSelfChoice] = useState<{ setup: string | null; on: boolean }>({
    setup: null,
    on: true
  })
  const storedHearSelf = setup ? loadHearSelf(setup) : null
  const hearSelf =
    hearSelfChoice.setup === setup ? hearSelfChoice.on : (storedHearSelf ?? hearSelfOff === null)

  const refreshDevices = useCallback(async (preferredId: string | null) => {
    const { inputs, outputs } = await listDevices()
    setDevices(inputs)
    setOutputs(outputs)
    setDeviceId(pickDevice(inputs, preferredId))
    // The saved choice, not the one in use: headphones that come back are picked again.
    setOutputId(pickDevice(outputs, loadSavedDeviceId(SAVED_OUTPUT_KEY)))
  }, [])

  const playingOn = output?.deviceId
  useEffect(() => {
    // A failed switch leaves the sound where it was, which still plays.
    if (playingOn) setOutputDevice(playingOn).catch(() => {})
  }, [playingOn])

  const enable = useCallback(async () => {
    setAccess('requesting')
    await getAudioContext().resume()
    if (!(await window.api.requestMicAccess())) return setAccess('denied')
    try {
      // Device labels stay blank until a stream has been opened once.
      closeInput(await openInput())
    } catch {
      return setAccess('denied')
    }
    await refreshDevices(loadSavedDeviceId())
    setAccess('granted')
  }, [refreshDevices])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void enable()
  }, [enable])

  useEffect(() => {
    if (access !== 'granted') return
    const onChange = (): void => void refreshDevices(deviceId)
    navigator.mediaDevices.addEventListener('devicechange', onChange)
    return () => navigator.mediaDevices.removeEventListener('devicechange', onChange)
  }, [access, deviceId, refreshDevices])

  return {
    access,
    devices,
    deviceId,
    deviceLabel: devices.find((d) => d.deviceId === deviceId)?.label || t('micCheck.microphone'),
    source,
    inputError,
    latencySec:
      estimatedLatency(
        getAudioContext(),
        inputLatencySec,
        setupKind(
          devices.find((d) => d.deviceId === deviceId),
          output
        )
      ) + learnedSec,
    outLoud,
    hearSelf: hearSelf && !outLoud,
    hearSelfOff,
    setHearSelf: (on) => {
      if (setup) saveHearSelf(setup, on)
      setHearSelfChoice({ setup, on })
    },
    paused,
    chooseDevice: (id) => {
      saveDeviceId(id)
      setDeviceId(id)
    },
    outputs,
    outputId: playingOn ?? null,
    chooseOutput: (id) => {
      saveDeviceId(id, SAVED_OUTPUT_KEY)
      setOutputId(id)
    },
    retryAccess: enable,
    setPaused,
    learnLatency: (bySec) => {
      if (!setup) return
      const sec = learnLatency(learnedSec, bySec)
      saveLearnedLatency(setup, sec)
      setLearned({ setup, sec })
    }
  }
}
