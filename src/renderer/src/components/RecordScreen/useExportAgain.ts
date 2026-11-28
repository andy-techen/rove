import { useEffect, useRef } from 'react'
import { ExportSettings, optionsToExportAgain } from '../../state/song/exportSettings'
import { ExportOptions } from '../../state/song/useExport'

/**
 * Opens the export dialog set up as an earlier export was made, once the song can be
 * exported (it may still be opening). `onTaken` clears the request.
 */
export function useExportAgain(
  request: ExportSettings | null,
  dir: string | undefined,
  canExport: boolean,
  open: (options: ExportOptions) => void,
  onTaken: () => void
): void {
  const taking = useRef(false)
  const latest = useRef({ open, onTaken })
  useEffect(() => {
    latest.current = { open, onTaken }
  })
  useEffect(() => {
    if (!request || !dir || !canExport || taking.current) return
    taking.current = true
    void optionsToExportAgain(dir, request).then((options) => {
      taking.current = false
      latest.current.onTaken()
      latest.current.open(options)
    })
  }, [request, dir, canExport])
}
