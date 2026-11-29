import { ReactNode, useCallback, useEffect, useId, useState } from 'react'
import { t } from '@shared/copy'
import { TEXT_SIZES, THEMES } from '@shared/preferences/appearance'
import type { AfterTake } from '@shared/preferences/recording'
import { useTextSize, useTheme } from '../../state/ui/colorScheme'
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
const TEXT_SIZE_OPTIONS = TEXT_SIZES.map((value) => ({
  value,
  label: t(`settings.textSizes.${value}`)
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

/** What Rove does for the singer after each take; polishing only with Premium. */
function AfterTakeSettings(): React.JSX.Element {
  const { prefs, setPref } = useRecordingPrefs()
  const canPolish = useFeature('autoPolish')
  const shown: AfterTake[] = canPolish
    ? ['lineUp', 'syncHarmony', 'polish']
    : ['lineUp', 'syncHarmony']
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

/** App settings in groups: recording, the look, and storage (folders and Rove's data). */
export function SettingsSection({ onMicCheck }: Props): React.JSX.Element {
  const { theme, setTheme } = useTheme()
  const { textSize, setTextSize } = useTextSize()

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
      </SettingsGroup>

      <SettingsGroup title={t('settings.groups.storage')}>
        <FolderSetting
          label={t('settings.songsFolder')}
          hint={t('settings.songsFolderHint')}
          changeLabel={t('settings.changeSongsFolder')}
          load={window.api.getSongsFolder}
          choose={window.api.chooseSongsFolder}
        />
        <FolderSetting
          label={t('settings.exportsFolder')}
          hint={t('settings.exportsFolderHint')}
          changeLabel={t('settings.changeExportsFolder')}
          load={window.api.getExportsFolder}
          choose={window.api.chooseExportsFolder}
        />
        <ClearData />
      </SettingsGroup>
    </div>
  )
}
