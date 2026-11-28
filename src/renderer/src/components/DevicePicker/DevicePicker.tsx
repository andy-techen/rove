import './DevicePicker.css'

interface Props {
  label: string
  /** A name for a device the system hasn't named yet, from its place in the list. */
  numbered(number: number): string
  devices: MediaDeviceInfo[]
  deviceId: string | null
  onChange(deviceId: string): void
}

export function DevicePicker({
  label,
  numbered,
  devices,
  deviceId,
  onChange
}: Props): React.JSX.Element {
  return (
    <label className="device-picker">
      <span className="device-picker-label">{label}</span>
      <select value={deviceId ?? ''} onChange={(e) => onChange(e.target.value)}>
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || numbered(i + 1)}
          </option>
        ))}
      </select>
    </label>
  )
}
