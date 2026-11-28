import { useEffect, useRef, useState } from 'react'
import { songFolderName } from '@shared/songs/project'
import { AppDialog, useAppDialog } from './components/AppDialog'
import { NewSongDialog } from './components/NewSongDialog'
import { SongbookDialog, SongbookView } from './components/SongbookDialog'
import type { ExportSettings } from './state/song/exportSettings'
import { MicCheck } from './components/MicCheck'
import { RecordScreen } from './components/RecordScreen'
import { Welcome } from './components/Welcome'
import { Snackbar } from './components/ui/Snackbar'
import { Command, onCommand, useShortcutKeys, useTextEdits } from './state/commands/commands'
import { syncKeymap } from './state/commands/keymap'
import { hasOnboarded, markOnboarded } from './state/ui/onboarding'
import { useMicrophone } from './state/transport/useMicrophone'
import { useTabs } from './state/tabs/useTabs'
import './App.css'

type Screen = 'micCheck' | 'record'

function App(): React.JSX.Element {
  const mic = useMicrophone()
  const [onboarded, setOnboarded] = useState(hasOnboarded)
  const [screen, setScreen] = useState<Screen>(onboarded ? 'record' : 'micCheck')
  const dialog = useAppDialog()
  const [naming, setNaming] = useState(false)
  const [songbookView, setSongbookView] = useState<SongbookView | null>(null)
  const setSongbookOpen = (open: boolean): void => setSongbookView(open ? 'songs' : null)
  // An export to make again, waiting for its song's tab to open.
  const [exportAgain, setExportAgain] = useState<{ dir: string; settings: ExportSettings } | null>(
    null
  )
  const tabs = useTabs(onboarded)

  const showMicCheck = screen === 'micCheck' || mic.access === 'denied'
  const tabInfo = tabs.tabs.map((tab) => ({
    id: tab.id,
    name: tabs.info[tab.id]?.name ?? tab.initial.name
  }))

  const finishMicCheck = (): void => {
    if (!onboarded) {
      markOnboarded()
      setOnboarded(true)
    }
    setScreen('record')
  }

  useEffect(syncKeymap, [])
  useShortcutKeys()
  useTextEdits()

  // App-wide commands. Song edits (undo, split…) are handled by the active tab.
  const menu = useRef<(action: Command) => void>(() => {})
  useEffect(() => {
    menu.current = (action) => {
      if (action === 'micCheck') setScreen('micCheck')
      else if (!onboarded) return
      else if (action === 'newSong') setNaming(true)
      else if (action === 'open') void tabs.open()
      else if (action === 'songbook') setSongbookOpen(true)
      else if (action === 'importProject') void tabs.importSongFile()
      else if (action === 'closeSong' && tabs.activeId) tabs.close(tabs.activeId)
      else if ((action === 'moveSongLeft' || action === 'moveSongRight') && tabs.activeId) {
        const at = tabs.tabs.findIndex((item) => item.id === tabs.activeId)
        tabs.move(tabs.activeId, action === 'moveSongLeft' ? at - 1 : at + 1)
      }
    }
  })
  useEffect(() => onCommand((action) => menu.current(action)), [])

  // A recent song picked from the Dock menu.
  const openSong = useRef<(folder: string) => void>(() => {})
  useEffect(() => {
    openSong.current = (folder) => {
      if (onboarded) void tabs.openByName(folder)
    }
  })
  useEffect(() => window.api.onOpenSong((folder) => openSong.current(folder)), [])

  // A Dock menu choice made while the window was closed, once its songs have reopened.
  const tookDockChoice = useRef(false)
  useEffect(() => {
    if (!tabs.restored || tookDockChoice.current) return
    tookDockChoice.current = true
    void window.api.takeDockChoice().then((choice) => {
      if (!choice) return
      if ('action' in choice) menu.current(choice.action)
      else openSong.current(choice.folder)
    })
  }, [tabs.restored])

  return (
    <>
      {/* Every open song stays mounted so switching tabs keeps its place and undo history. */}
      {tabs.tabs.map((tab) => (
        <RecordScreen
          key={tab.id}
          tabId={tab.id}
          initial={tab.initial}
          active={!showMicCheck && tab.id === tabs.activeId}
          tabs={tabInfo}
          mic={mic}
          onInfo={(info) => tabs.setInfo(tab.id, info)}
          onSwitch={tabs.switchTo}
          onMove={tabs.move}
          onClose={tabs.close}
          onNew={() => setNaming(true)}
          onSongbook={() => setSongbookOpen(true)}
          onShowExports={() => setSongbookView('exports')}
          exportAgain={
            exportAgain && exportAgain.dir === (tabs.info[tab.id]?.dir ?? tab.initial.dir)
              ? exportAgain.settings
              : null
          }
          onExportAgainTaken={() => setExportAgain(null)}
        />
      ))}
      {!showMicCheck && tabs.restored && tabs.tabs.length === 0 && (
        <Welcome
          onNew={() => setNaming(true)}
          onOpen={() => void tabs.open()}
          onImport={() => void tabs.importSongFile()}
          onSongbook={() => setSongbookOpen(true)}
          onOpenSong={(folder) => void tabs.openByName(folder)}
        />
      )}
      {!showMicCheck && tabs.error && <p className="error app-error">{tabs.error}</p>}
      <Snackbar />
      {showMicCheck && <MicCheck mic={mic} onboarding={!onboarded} onDone={finishMicCheck} />}
      {dialog.section && (
        <AppDialog
          section={dialog.section}
          onSection={dialog.show}
          onClose={dialog.close}
          onMicCheck={() => {
            dialog.close()
            setScreen('micCheck')
          }}
        />
      )}
      {naming && (
        <NewSongDialog
          onCreate={(name, artist, note) => {
            setNaming(false)
            void tabs.newSong(name, artist, note)
          }}
          onClose={() => setNaming(false)}
        />
      )}
      {songbookView && (
        <SongbookDialog
          initialView={songbookView}
          openFolders={tabs.tabs.map((tab) => {
            return songFolderName(tabs.info[tab.id]?.dir ?? tab.initial.dir)
          })}
          onOpen={(folder) => {
            setSongbookOpen(false)
            void tabs.openByName(folder)
          }}
          onNew={() => {
            setSongbookOpen(false)
            setNaming(true)
          }}
          onImport={() => {
            setSongbookOpen(false)
            void tabs.importSongFile()
          }}
          onStart={(name, artist, note) => {
            setSongbookOpen(false)
            void tabs.newSong(name, artist, note)
          }}
          onExportAgain={(dir, settings) => {
            setSongbookOpen(false)
            setExportAgain({ dir, settings })
            const tab = tabs.tabs.find((it) => (tabs.info[it.id]?.dir ?? it.initial.dir) === dir)
            if (tab) tabs.switchTo(tab.id)
            else void tabs.openByName(songFolderName(dir))
          }}
          onClose={() => setSongbookOpen(false)}
        />
      )}
    </>
  )
}

export default App
