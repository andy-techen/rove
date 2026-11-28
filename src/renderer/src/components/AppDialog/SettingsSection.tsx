import { ReactNode, useEffect, useId, useState } from 'react'
import { t } from '@shared/copy'
import { TEXT_SIZES, THEMES } from '@shared/preferences/appearance'
import { useTextSize, useTheme } from '../../state/ui/colorScheme'
import { showSnack } from '../../state/ui/snackbar'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { HelpTip } from '../ui/HelpTip'
import { Segmented } from '../ui/Segmented'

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
    <>
      <span className="settings-label">
        {label}
        <HelpTip text={hint} />
      </span>
      <div className="settings-folder">
        <span className="settings-path" title={folder ?? undefined}>
          {folder}
        </span>
        <Button size="sm" variant="quiet" aria-label={changeLabel} onClick={() => void change()}>
          {t('settings.changeFolder')}
        </Button>
      </div>
    </>
  )
}

/** A titled group of settings, its rows lined up with every other group's. */
function SettingsGroup({
  title,
  danger = false,
  children
}: {
  title: string
  /** Steps that can't be taken back, set apart so they're never hit by accident. */
  danger?: boolean
  children: ReactNode
}): React.JSX.Element {
  const id = useId()
  return (
    <section
      className={danger ? 'settings-group settings-group-danger' : 'settings-group'}
      aria-labelledby={id}
    >
      <h3 id={id} className="settings-heading">
        {title}
      </h3>
      {children}
    </section>
  )
}

/** Clearing what Rove keeps outside the songs folder; all data asks first. */
function ClearData(): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)

  const clearCache = async (): Promise<void> => {
    await window.api.clearCache()
    showSnack(t('settings.cacheCleared'))
  }

  return (
    <>
      {/* What each step does is said up front, not behind help: these can't be undone. */}
      <div className="settings-row">
        <div className="settings-row-text">
          <span>{t('settings.freeSpace')}</span>
          <span className="settings-row-detail">{t('settings.freeSpaceDetail')}</span>
        </div>
        <Button size="sm" variant="quiet" onClick={() => void clearCache()}>
          {t('settings.clearCache')}
        </Button>
      </div>
      <div className="settings-row">
        <div className="settings-row-text">
          <span>{t('settings.startFresh')}</span>
          <span className="settings-row-detail">{t('settings.startFreshDetail')}</span>
        </div>
        <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
          {t('settings.clearAll')}
        </Button>
      </div>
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

/** App settings in groups: recording, folders, the look, and clearing Rove's data. */
export function SettingsSection({ onMicCheck }: Props): React.JSX.Element {
  const { theme, setTheme } = useTheme()
  const { textSize, setTextSize } = useTextSize()

  return (
    <div className="settings">
      <SettingsGroup title={t('settings.groups.recording')}>
        <span className="settings-label">
          {t('settings.micAndHeadphones')}
          <HelpTip text={t('settings.recordingHint')} />
        </span>
        <div>
          <Button size="sm" variant="quiet" onClick={onMicCheck}>
            {t('settings.soundCheck')}
          </Button>
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.groups.folders')}>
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
      </SettingsGroup>

      <SettingsGroup title={t('settings.groups.look')}>
        <span className="settings-label">{t('settings.appearance')}</span>
        <Segmented
          label={t('settings.appearance')}
          options={THEME_OPTIONS}
          value={theme}
          onChange={setTheme}
        />
        <span className="settings-label">{t('settings.textSize')}</span>
        <Segmented
          label={t('settings.textSize')}
          options={TEXT_SIZE_OPTIONS}
          value={textSize}
          onChange={setTextSize}
        />
      </SettingsGroup>

      <SettingsGroup title={t('settings.groups.danger')} danger>
        <ClearData />
      </SettingsGroup>
    </div>
  )
}
