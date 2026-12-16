import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Game, PlatformId, ThemeMode } from '@shared/types'
import { PLATFORM_IDS, platformLabel } from '@shared/types'
import { buildMatcher, filterAndSort, SORT_OPTIONS, type SortDir, type SortKey } from './lib/library'
import { errorMessage } from './lib/format'
import { usePersistentState } from './lib/usePersistentState'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { GameGrid } from './components/GameGrid'
import { GameDetails } from './components/GameDetails'
import { AddGamesDialog } from './components/AddGamesDialog'
import { GameSettingsDialog } from './components/GameSettingsDialog'
import { MessageBox, type MessageKind } from './components/win95'

const api = window.api

interface ViewPrefs {
  sortKey: SortKey
  sortDir: SortDir
  hiddenPlatforms: PlatformId[]
}

const DEFAULT_PREFS: ViewPrefs = { sortKey: 'name', sortDir: 'asc', hiddenPlatforms: [] }

interface Message {
  title: string
  text: string
  kind: MessageKind
}

export default function App(): JSX.Element {
  const [games, setGames] = useState<Game[]>([])
  const [loaded, setLoaded] = useState(false)
  const [theme, setTheme] = useState<ThemeMode>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  )
  const [running, setRunning] = useState<Set<string>>(new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [prefs, setPrefs] = usePersistentState<ViewPrefs>('view-prefs', DEFAULT_PREFS)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsId, setSettingsId] = useState<string | null>(null)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [fetching, setFetching] = useState<Set<string>>(new Set())

  // Initial load and live updates from the main process.
  useEffect(() => {
    Promise.all([api.listGames(), api.getSettings(), api.getRunningGames(), api.getMetadataPending()]).then(
      ([list, settings, ids, pending]) => {
        setGames(list)
        setTheme(settings.theme)
        setRunning(new Set(ids))
        setFetching(new Set(pending))
        setLoaded(true)
      }
    )
    const offs = [
      api.onLibraryChanged(setGames),
      api.onRunningChanged((ids) => setRunning(new Set(ids))),
      api.onMetadataPending((ids) => setFetching(new Set(ids))),
      api.onLaunchError(({ message }) => setMessage({ title: 'Could not start game', text: message, kind: 'error' }))
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggleTheme = (): void => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    void api.setSettings({ theme: next })
  }

  const hiddenPlatforms = useMemo(() => new Set(prefs.hiddenPlatforms), [prefs.hiddenPlatforms])
  const matcher = useMemo(() => buildMatcher(query), [query])
  const visible = useMemo(
    () => filterAndSort(games, { matcher, hiddenPlatforms, sortKey: prefs.sortKey, sortDir: prefs.sortDir }),
    [games, matcher, hiddenPlatforms, prefs.sortKey, prefs.sortDir]
  )
  const platformCounts = useMemo(() => {
    const counts = new Map<PlatformId, number>()
    for (const g of games) counts.set(g.platform, (counts.get(g.platform) ?? 0) + 1)
    return counts
  }, [games])

  // Drop the selection if the selected game is filtered out or removed.
  useEffect(() => {
    if (selectedId && !visible.some((g) => g.id === selectedId)) setSelectedId(null)
  }, [visible, selectedId])

  const detailsGame = detailsId ? games.find((g) => g.id === detailsId) : undefined
  useEffect(() => {
    if (detailsId && loaded && !detailsGame) setDetailsId(null)
  }, [detailsId, detailsGame, loaded])

  // Escape closes the details page, or clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || document.querySelector('.dialog')) return
      if (detailsId) setDetailsId(null)
      else setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detailsId])

  const run = useCallback(async (title: string, action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (err) {
      setMessage({ title, text: errorMessage(err), kind: 'error' })
    }
  }, [])

  const play = (id: string): Promise<void> => run('Could not start game', () => api.launchGame(id))
  const stop = (id: string): Promise<void> => run('Could not stop game', () => api.stopGame(id))
  const openGame = (id: string): void => {
    setSelectedId(id)
    setDetailsId(id)
  }
  const favorites = useMemo(
    () => games.filter((g) => g.favorite).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })),
    [games]
  )

  const settingsGame = settingsId ? games.find((g) => g.id === settingsId) : undefined
  const removeGame = removeId ? games.find((g) => g.id === removeId) : undefined
  const sortLabel = SORT_OPTIONS.find((o) => o.key === prefs.sortKey)?.label ?? ''

  return (
    <div className="app window">
      <TitleBar theme={theme} onToggleTheme={toggleTheme} />

      <div className="workspace">
        <Sidebar
          query={query}
          onQueryChange={setQuery}
          queryError={matcher.error}
          sortKey={prefs.sortKey}
          sortDir={prefs.sortDir}
          onSortChange={(sortKey, sortDir) => setPrefs((p) => ({ ...p, sortKey, sortDir }))}
          hiddenPlatforms={hiddenPlatforms}
          onTogglePlatform={(id) =>
            setPrefs((p) => ({
              ...p,
              hiddenPlatforms: p.hiddenPlatforms.includes(id)
                ? p.hiddenPlatforms.filter((x) => x !== id)
                : [...p.hiddenPlatforms, id]
            }))
          }
          onSetAllPlatforms={(show) => setPrefs((p) => ({ ...p, hiddenPlatforms: show ? [] : [...PLATFORM_IDS] }))}
          platformCounts={platformCounts}
          favorites={favorites}
          activeGameId={detailsGame?.id ?? null}
          onOpenGame={openGame}
          onAddGames={() => setAddOpen(true)}
        />

        <main className="content sunken">
          {!loaded ? null : detailsGame ? (
            <GameDetails
              game={detailsGame}
              running={running.has(detailsGame.id)}
              onBack={() => setDetailsId(null)}
              onPlay={() => play(detailsGame.id)}
              onStop={() => stop(detailsGame.id)}
              fetching={fetching.has(detailsGame.id)}
              onOpenSettings={() => setSettingsId(detailsGame.id)}
              onToggleFavorite={() => run('Could not update favorites', () => api.updateGame(detailsGame.id, { favorite: !detailsGame.favorite }))}
            />
          ) : (
            <GameGrid
              games={visible}
              totalCount={games.length}
              selectedId={selectedId}
              running={running}
              onSelect={setSelectedId}
              onPlay={play}
              onStop={stop}
              onDetails={openGame}
              onAddGames={() => setAddOpen(true)}
            />
          )}
        </main>
      </div>

      <footer className="statusbar">
        <div className="status-cell sunken">
          {visible.length === games.length ? `${games.length} games` : `${visible.length} of ${games.length} games`}
        </div>
        <div className="status-cell sunken">
          Sorted by {sortLabel} {prefs.sortDir === 'asc' ? '▲' : '▼'}
        </div>
        <div className="status-cell sunken status-grow">
          {running.size > 0
            ? `Playing: ${games
                .filter((g) => running.has(g.id))
                .map((g) => g.name)
                .join(', ')}`
            : fetching.size > 0
              ? `Looking up details for ${fetching.size} game${fetching.size === 1 ? '' : 's'}...`
              : detailsGame
              ? `${detailsGame.name} (${platformLabel(detailsGame.platform)})`
              : 'Ready'}
        </div>
      </footer>

      {addOpen && (
        <AddGamesDialog
          onClose={() => setAddOpen(false)}
          onAdd={async (inputs) => {
            await api.addGames(inputs)
            setAddOpen(false)
          }}
        />
      )}

      {settingsGame && (
        <GameSettingsDialog
          key={settingsGame.id}
          game={settingsGame}
          fetching={fetching.has(settingsGame.id)}
          onClose={() => setSettingsId(null)}
          onRemove={() => setRemoveId(settingsGame.id)}
          run={run}
        />
      )}

      {removeGame && (
        <MessageBox
          title="Remove game"
          kind="warning"
          danger
          confirmLabel="Remove"
          onClose={() => setRemoveId(null)}
          onConfirm={async () => {
            setRemoveId(null)
            await run('Could not remove game', () => api.removeGame(removeGame.id))
          }}
        >
          Remove <b>{removeGame.name}</b> from your library?
          <br />
          The game itself stays installed; only its library entry, play time and images are removed.
        </MessageBox>
      )}

      {message && (
        <MessageBox title={message.title} kind={message.kind} onClose={() => setMessage(null)}>
          <span className="pre">{message.text}</span>
        </MessageBox>
      )}
    </div>
  )
}
