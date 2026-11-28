import { t } from '@shared/copy'
import type { SetupKind } from './latency'

const SAVED_DEVICE_KEY = 'rove.inputDeviceId'
// Chromium's id for "whatever the system's input is set to".
export const SYSTEM_DEFAULT_ID = 'default'

/**
 * Whether this is the Mac's current input, the one whose volume Rove can set: "Default",
 * or the same mic picked by name (Chromium gives both entries the same group).
 */
export function isSystemInput(inputs: MediaDeviceInfo[], deviceId: string | null): boolean {
  if (deviceId === SYSTEM_DEFAULT_ID) return true
  const system = inputs.find((d) => d.deviceId === SYSTEM_DEFAULT_ID)
  const chosen = inputs.find((d) => d.deviceId === deviceId)
  return !!system?.groupId && system.groupId === chosen?.groupId
}

/** The preferred mic or output if it's still connected, else the system's, else the first. */
export function pickDevice(devices: MediaDeviceInfo[], preferredId: string | null): string | null {
  if (preferredId && devices.some((d) => d.deviceId === preferredId)) return preferredId
  if (devices.some((d) => d.deviceId === SYSTEM_DEFAULT_ID)) return SYSTEM_DEFAULT_ID
  return devices[0]?.deviceId ?? null
}

/** Where Rove's sound plays: the singer's chosen output, falling back like `pickDevice`. */
export function currentOutput(
  outputs: MediaDeviceInfo[],
  outputId: string | null
): MediaDeviceInfo | undefined {
  const id = pickDevice(outputs, outputId)
  return outputs.find((d) => d.deviceId === id)
}

// Output names that play into the room, where the mic would hear itself and howl.
// Anything else (headphones, earbuds, an interface) is trusted to keep the sound
// at the singer's ears.
const OUT_LOUD = /speaker|display audio/i

/** Whether this output plays into the room rather than into headphones. */
export function playsOutLoud(output: MediaDeviceInfo | undefined): boolean {
  return !!output && OUT_LOUD.test(output.label)
}

// Chromium prefixes the system's current device with this in its label.
const DEFAULT_PREFIX = /^Default - /
// The device's own name, the same whether picked as the system's or by name.
const deviceName = (d: MediaDeviceInfo): string => d.label.replace(DEFAULT_PREFIX, '')
// The Mac's own mic and headphone jack share a group but don't play the mic back.
const BUILT_IN = /built-in/i

/**
 * Whether the output is the chosen mic itself: headphones plugged into a USB mic or
 * interface, which plays the singer's voice to them with no delay. Rove playing it as
 * well would arrive a moment late and sound like an echo.
 */
export function monitorsItself(
  inputs: MediaDeviceInfo[],
  deviceId: string | null,
  output: MediaDeviceInfo | undefined
): boolean {
  const input = inputs.find((d) => d.deviceId === deviceId)
  if (!input || !output || BUILT_IN.test(input.label)) return false
  return (
    (!!input.groupId && input.groupId === output.groupId) ||
    deviceName(input) === deviceName(output)
  )
}

// Chromium names Bluetooth devices with this suffix: "AirPods (Bluetooth)".
const BLUETOOTH = /\(bluetooth/i

/** The kind of setup, for the delay Chromium doesn't report, from the devices' names. */
export function setupKind(
  input: MediaDeviceInfo | undefined,
  output: MediaDeviceInfo | undefined
): SetupKind {
  if (output && BLUETOOTH.test(output.label)) {
    return input && BLUETOOTH.test(input.label) ? 'bluetoothMic' : 'bluetooth'
  }
  return output && BUILT_IN.test(output.label) ? 'builtIn' : 'wired'
}

export type HearSelfOff = 'ownMonitoring' | 'bluetooth'

/**
 * Why Rove playing the singer's voice back should start off on this setup, if it
 * should. Over Bluetooth it arrives a good tenth of a second late and sounds like an
 * echo; nothing can make it sooner.
 */
export function hearSelfStartsOff(
  inputs: MediaDeviceInfo[],
  deviceId: string | null,
  output: MediaDeviceInfo | undefined
): HearSelfOff | null {
  if (monitorsItself(inputs, deviceId, output)) return 'ownMonitoring'
  if (output && BLUETOOTH.test(output.label)) return 'bluetooth'
  return null
}

export function loadSavedDeviceId(key = SAVED_DEVICE_KEY): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function saveDeviceId(deviceId: string, key = SAVED_DEVICE_KEY): void {
  try {
    localStorage.setItem(key, deviceId)
  } catch {
    // Remembering the device is a convenience; losing it just means re-picking.
  }
}

export const SAVED_OUTPUT_KEY = 'rove.outputDeviceId'

// Delays learned before Rove started from a delay per kind of setup made up for a
// different start, so learning begins again under a new key.
const LEARNED_LATENCY_KEY = 'rove.learnedDelay'

/**
 * Names a recording setup: this mic with this output. The unreported delay belongs to
 * the pair (the same mic is late with Bluetooth headphones, on time with wired ones).
 */
export function setupKey(inputId: string, output: MediaDeviceInfo | undefined): string {
  return `${inputId}|${output ? deviceName(output) : ''}`
}

function learnedLatencies(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LEARNED_LATENCY_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

/** The extra delay Rove learned for this setup from takes the singer lined up. */
export function loadLearnedLatency(key: string): number {
  const sec = learnedLatencies()[key]
  return typeof sec === 'number' && Number.isFinite(sec) ? sec : 0
}

export function saveLearnedLatency(key: string, sec: number): void {
  try {
    localStorage.setItem(LEARNED_LATENCY_KEY, JSON.stringify({ ...learnedLatencies(), [key]: sec }))
  } catch {
    // Like the saved mic: losing it only means lining up the next take by hand.
  }
}

const HEAR_SELF_KEY = 'rove.hearSelf'

/** Whether the singer chose to hear themselves through Rove on this setup; null if never. */
export function loadHearSelf(key: string): boolean | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HEAR_SELF_KEY) ?? '{}')
    const value =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>)[key] : null
    return typeof value === 'boolean' ? value : null
  } catch {
    return null
  }
}

export function saveHearSelf(key: string, on: boolean): void {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HEAR_SELF_KEY) ?? '{}')
    const all = parsed && typeof parsed === 'object' ? parsed : {}
    localStorage.setItem(HEAR_SELF_KEY, JSON.stringify({ ...all, [key]: on }))
  } catch {
    // Losing the choice only brings back the default for this setup.
  }
}

export function describeInputError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  switch (name) {
    case 'NotAllowedError':
      return t('inputErrors.blocked')
    case 'NotFoundError':
    case 'OverconstrainedError':
      return t('inputErrors.gone')
    case 'NotReadableError':
      return t('inputErrors.busy')
    default:
      return t('inputErrors.generic')
  }
}
