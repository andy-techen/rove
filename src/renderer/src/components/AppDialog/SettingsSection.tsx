import { CSSProperties, ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { t } from '@shared/copy'
import { TEXT_SIZES, THEMES, WAVEFORM_STYLES } from '@shared/preferences/appearance'
import { AFTER_TAKE, type AfterTake } from '@shared/preferences/recording'
import { EXPORT_QUALITIES } from '@shared/preferences/exporting'
import { fontFamilyOf, fontsOnThisMachine } from '../../audio/export/videoFonts'
import { useExportPrefs } from '../../state/song/useExportPrefs'
import { FontGrid } from '../FontGrid'
import { raised } from '../ui/Raised'
import { useOutsideClose } from '../ui/useOutsideClose'
import { useTextSize, useTheme, useWaveformStyle } from '../../state/ui/colorScheme'
import { showSnack } from '../../state/ui/snackbar'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { HelpTip } from '../ui/HelpTip'
import { Segmented } from '../ui/Segmented'
import { Switch } from '../ui/Switch'
import { formatSize } from '../../state/ui/format'
import { useFeature } from '../../state/license/useFeature'
import { useRecordingPrefs } from '../../state/transport/useRecordingPrefs'

const THEME_OPTIONS = THEMES.map((value) => ({ value, label: t(`menu.themes.${value}`) }))
const QUALITY_OPTIONS = EXPORT_QUALITIES.map((value) => ({
  value,
  label: t(`settings.exportQualities.${value}`)
}))
const TEXT_SIZE_OPTIONS = TEXT_SIZES.map((value) => ({
  value,
  label: t(`settings.textSizes.${value}`)
}))
const WAVEFORM_OPTIONS = WAVEFORM_STYLES.map((value) => ({
  value,
  label: t(`settings.waveforms.${value}`)
}))

interface FolderProps {
  label: string
  hint: string
  /** The Change button's accessible name, saying which folder. */
  changeLabel: string
  load(): Promise<string>
  choose(): Promise<string | null>
}

/** One setting: its name (with help) on the left, its control on the right. */
function SettingRow({
  label,
  help,
  detail,
  children
}: {
  label: string
  help?: string
  /** A value shown small under the name, cut short if long (a folder's path). */
  detail?: string | null
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className="settings-row">
      <div className="settings-name">
        <span className="settings-label">
          {label}
          {help && <HelpTip text={help} />}
        </span>
        {detail && (
          <span className="settings-detail" title={detail}>
            {detail}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

/** A folder Rove saves into, with a button to pick another. */
function FolderSetting({ label, hint, changeLabel, load, choose }: FolderProps): React.JSX.Element {
  const [folder, setFolder] = useState<string | null>(null)
  useEffect(() => {
    void load().then(setFolder)
  }, [load])

  const change = async (): Promise<void> => {
    const chosen = await choose()
    if (chosen) setFolder(chosen)
  }

  return (
    <SettingRow label={label} help={hint} detail={folder}>
      <Button size="sm" variant="quiet" aria-label={changeLabel} onClick={() => void change()}>
        {t('settings.changeFolder')}
      </Button>
    </SettingRow>
  )
}

/** A titled group of settings. */
function SettingsGroup({
  title,
  children
}: {
  title: string
  children: ReactNode
}): React.JSX.Element {
  const id = useId()
  return (
    <section className="settings-group" aria-labelledby={id}>
      <h3 id={id} className="settings-heading">
        {title}
      </h3>
      {children}
    </section>
  )
}

/** What Rove does for the singer after each take; polishing and Best take only with Premium. */
function AfterTakeSettings(): React.JSX.Element {
  const { prefs, setPref } = useRecordingPrefs()
  const premium: Partial<Record<AfterTake, boolean>> = {
    polish: useFeature('autoPolish'),
    bestTake: useFeature('bestTake')
  }
  const shown = AFTER_TAKE.filter((key) => premium[key] ?? true)
  return (
    <>
      {shown.map((key) => (
        <SettingRow
          key={key}
          label={t(`settings.afterTake.${key}`)}
          help={t(`settings.afterTake.${key}Hint`)}
        >
          <Switch
            label={t(`settings.afterTake.${key}`)}
            hideLabel
            checked={prefs[key]}
            onChange={(on) => setPref(key, on)}
          />
        </SettingRow>
      ))}
    </>
  )
}

/** The font a video's words and lyrics start in, picked from samples of each. */
function VideoFontSetting(): React.JSX.Element {
  const { prefs, setPrefs } = useExportPrefs()
  const [open, setOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useOutsideClose(wrapper, open, close)
  const name = t(`export.video.fonts.${prefs.font}`)
  return (
    <SettingRow label={t('settings.videoFont')} help={t('settings.videoFontHint')}>
      <div ref={wrapper} className="settings-font">
        <Button
          size="sm"
          variant="quiet"
          style={{ '--words-font': fontFamilyOf(prefs.font) } as CSSProperties}
          aria-label={t('settings.videoFontButton', { name })}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {name}
        </Button>
        {open && (
          <div className={`settings-font-picker ${raised}`}>
            <FontGrid
              font={prefs.font}
              fonts={fontsOnThisMachine()}
              onFont={(font) => setPrefs({ font })}
            />
          </div>
        )}
      </div>
    </SettingRow>
  )
}

/** How exports come out: where they're saved, their quality and a video's font. */
function ExportSettings(): React.JSX.Element {
  const { prefs, setPrefs } = useExportPrefs()
  return (
    <SettingsGroup title={t('settings.groups.exports')}>
      <FolderSetting
        label={t('settings.exportsFolder')}
        hint={t('settings.exportsFolderHint')}
        changeLabel={t('settings.changeExportsFolder')}
        load={window.api.getExportsFolder}
        choose={window.api.chooseExportsFolder}
      />
      <SettingRow label={t('settings.exportQuality')} help={t('settings.exportQualityHint')}>
        <Segmented
          label={t('settings.exportQuality')}
          options={QUALITY_OPTIONS}
          value={prefs.quality}
          onChange={(quality) => setPrefs({ quality })}
        />
      </SettingRow>
      <VideoFontSetting />
    </SettingsGroup>
  )
}

/** Clearing what Rove keeps outside the songs folder; the cache shows the room it frees. */
function ClearData(): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const [cacheSize, setCacheSize] = useState<number | null>(null)
  const measure = useCallback(() => {
    window.api.cacheSize().then(setCacheSize, () => setCacheSize(null))
  }, [])
  useEffect(measure, [measure])

  const clearCache = async (): Promise<void> => {
    await window.api.clearCache()
    measure()
    showSnack(t('settings.cacheCleared'))
  }

  return (
    <>
      <SettingRow
        label={t('settings.freeSpace')}
        help={t('settings.freeSpaceDetail')}
        detail={cacheSize === null ? null : formatSize(cacheSize)}
      >
        <Button size="sm" variant="quiet" onClick={() => void clearCache()}>
          {t('settings.clearCache')}
        </Button>
      </SettingRow>
      <SettingRow label={t('settings.startFresh')} help={t('settings.startFreshDetail')}>
        <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
          {t('settings.clearAll')}
        </Button>
      </SettingRow>
      {confirming && (
        <ConfirmDialog
          title={t('settings.clearAllTitle')}
          message={t('settings.clearAllWarning')}
          confirmLabel={t('settings.clearAllConfirm')}
          danger
          sizeKey="clearAllData"
          // Rove restarts once it's done, so there's nothing to close afterwards.
          onConfirm={() => void window.api.clearAllData()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}

interface Props {
  /** Closes the dialog and opens the mic check. */
  onMicCheck(): void
}

/** App settings in groups: recording, the look, exports, and storage (songs and Rove's data). */
export function SettingsSection({ onMicCheck }: Props): React.JSX.Element {
  const { theme, setTheme } = useTheme()
  const { textSize, setTextSize } = useTextSize()
  const waveform = useWaveformStyle()

  return (
    <div className="settings">
      <SettingsGroup title={t('settings.groups.recording')}>
        <SettingRow label={t('settings.micAndHeadphones')} help={t('settings.recordingHint')}>
          <Button size="sm" variant="quiet" onClick={onMicCheck}>
            {t('settings.soundCheck')}
          </Button>
        </SettingRow>
        <AfterTakeSettings />
      </SettingsGroup>

      <SettingsGroup title={t('settings.groups.look')}>
        <SettingRow label={t('settings.appearance')}>
          <Segmented
            label={t('settings.appearance')}
            options={THEME_OPTIONS}
            value={theme}
            onChange={setTheme}
          />
        </SettingRow>
        <SettingRow label={t('settings.textSize')}>
          <Segmented
            label={t('settings.textSize')}
            options={TEXT_SIZE_OPTIONS}
            value={textSize}
            onChange={setTextSize}
          />
        </SettingRow>
        <SettingRow label={t('settings.waveform')}>
          <Segmented
            label={t('settings.waveform')}
            options={WAVEFORM_OPTIONS}
            value={waveform}
            onChange={(style) => void window.api.setWaveform(style)}
          />
        </SettingRow>
      </SettingsGroup>

      <ExportSettings />

      <SettingsGroup title={t('settings.groups.storage')}>
        <FolderSetting
          label={t('settings.songsFolder')}
          hint={t('settings.songsFolderHint')}
          changeLabel={t('settings.changeSongsFolder')}
          load={window.api.getSongsFolder}
          choose={window.api.chooseSongsFolder}
        />
        <ClearData />
      </SettingsGroup>
    </div>
  )
}
