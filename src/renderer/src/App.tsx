import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Collection, Game, PlatformId, Settings, UpdateState } from '@shared/types'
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
import { SettingsPage } from './components/SettingsPage'
import { CollectionsPage } from './components/CollectionsPage'
import { AddToCollectionDialog, CollectionNameDialog } from './components/CollectionDialogs'
import { MessageBox, type MessageKind } from './components/win95'

const api = window.api

interface ViewPrefs {
  sortKey: SortKey
  sortDir: SortDir
  hiddenPlatforms: PlatformId[]
}

const DEFAULT_PREFS: ViewPrefs = { sortKey: 'name', sortDir: 'asc', hiddenPlatforms: [] }

/** Page ids in the navigation history (game ids are UUIDs, so no clash). */
const SETTINGS_PAGE = 'settings'
const COLLECTIONS_PAGE = 'collections'
const COLLECTION_PREFIX = 'collection:'
const isSpecialPage = (page: string): boolean =>
  page === SETTINGS_PAGE || page === COLLECTIONS_PAGE || page.startsWith(COLLECTION_PREFIX)

interface Message {
  title: string
  text: string
  kind: MessageKind
}

export default function App(): JSX.Element {
  const [games, setGames] = useState<Game[]>([])
  const [loaded, setLoaded] = useState(false)
  const [settings, setSettings] = useState<Settings>(() => ({
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }))
  const theme = settings.theme
  const [running, setRunning] = useState<Set<string>>(new Set())
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])
  // Page history for back/forward: null is the library grid; SETTINGS_PAGE, COLLECTIONS_PAGE and
  // COLLECTION_PREFIX + id are those pages; any other string is a game's details page.
  const [nav, setNav] = useState<{ pages: (string | null)[]; index: number }>({ pages: [null], index: 0 })
  const page = nav.pages[nav.index]
  const onSettingsPage = page === SETTINGS_PAGE
  const openCollectionId = page?.startsWith(COLLECTION_PREFIX) ? page.slice(COLLECTION_PREFIX.length) : null
  const onCollectionsPage = page === COLLECTIONS_PAGE || openCollectionId !== null
  const detailsId = page === null || isSpecialPage(page) ? null : page
  const [collectionPicker, setCollectionPicker] = useState<string | null>(null)
  const [nameDialog, setNameDialog] = useState<{ rename?: Collection } | null>(null)
  const [deleteCollection, setDeleteCollection] = useState<Collection | null>(null)
  const navigate = useCallback((page: string | null) => {
    setNav((n) => (n.pages[n.index] === page ? n : { pages: [...n.pages.slice(0, n.index + 1), page], index: n.index + 1 }))
  }, [])
  const goBack = useCallback(() => setNav((n) => (n.index > 0 ? { ...n, index: n.index - 1 } : n)), [])
  const goForward = useCallback(() => setNav((n) => (n.index < n.pages.length - 1 ? { ...n, index: n.index + 1 } : n)), [])
  const setDetailsId = navigate
  const [query, setQuery] = useState('')
  const [prefs, setPrefs] = usePersistentState<ViewPrefs>('view-prefs', DEFAULT_PREFS)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsId, setSettingsId] = useState<string | null>(null)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [fetching, setFetching] = useState<Set<string>>(new Set())
  const [bulkDelete, setBulkDelete] = useState<{ ids: string[]; done: (deleted: boolean) => void } | null>(null)

  // Initial load and live updates from the main process.
  useEffect(() => {
    Promise.all([api.listGames(), api.getSettings(), api.getRunningGames(), api.getMetadataPending(), api.listCollections()]).then(
      ([list, saved, ids, pending, groups]) => {
        setGames(list)
        setSettings(saved)
        setCollections(groups)
        setRunning(new Set(ids))
        setFetching(new Set(pending))
        setLoaded(true)
      }
    )
    void api.getUpdateState().then(setUpdate)
    const offs = [
      api.onUpdateState(setUpdate),
      api.onLibraryChanged(setGames),
      api.onCollectionsChanged(setCollections),
      api.onRunningChanged((ids) => setRunning(new Set(ids))),
      api.onMetadataPending((ids) => setFetching(new Set(ids))),
      api.onLaunchError(({ message }) => setMessage({ title: 'Could not start game', text: message, kind: 'error' }))
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  /** Save settings. Simple choices show at once; the saved values then replace them. Rejects on error. */
  const changeSettings = useCallback(async (patch: Partial<Settings>): Promise<void> => {
    if (patch.steamGridDbKey === undefined) setSettings((s) => ({ ...s, ...patch }))
    setSettings(await api.setSettings(patch))
  }, [])

  /** Restart to update, after a warning if a game is running (its play time would be lost). */
  const restartToUpdate = useCallback(() => {
    if (running.size > 0) setConfirmRestart(true)
    else api.installUpdate()
  }, [running])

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

  // A launcher with no games leaves the list, so forget it was hidden: when it comes back it shows.
  useEffect(() => {
    if (!loaded) return
    if (prefs.hiddenPlatforms.some((id) => !platformCounts.has(id)))
      setPrefs((p) => ({ ...p, hiddenPlatforms: p.hiddenPlatforms.filter((id) => platformCounts.has(id)) }))
  }, [loaded, platformCounts, prefs.hiddenPlatforms, setPrefs])

  // Drop the selection if the selected game is filtered out or removed.
  useEffect(() => {
    if (selectedId && !visible.some((g) => g.id === selectedId)) setSelectedId(null)
  }, [visible, selectedId])

  const detailsGame = detailsId ? games.find((g) => g.id === detailsId) : undefined

  // Drop removed games from the history, merging the neighbours that end up side by side.
  useEffect(() => {
    if (!loaded) return
    setNav((n) => {
      const ids = new Set(games.map((g) => g.id))
      for (const c of collections) ids.add(COLLECTION_PREFIX + c.id)
      const pages: (string | null)[] = []
      let index = 0
      n.pages.forEach((page, i) => {
        const keep = page === null || page === SETTINGS_PAGE || page === COLLECTIONS_PAGE || ids.has(page)
        if (keep && pages[pages.length - 1] !== page) pages.push(page)
        if (i === n.index) index = Math.max(0, pages.length - 1)
      })
      if (pages.length === 0) pages.push(null)
      return pages.length === n.pages.length ? n : { pages, index: Math.min(index, pages.length - 1) }
    })
  }, [games, collections, loaded])

  // Mouse back/forward side buttons and Alt+Left/Right move through the page history.
  useEffect(() => {
    const onMouse = (e: MouseEvent): void => {
      if (e.button !== 3 && e.button !== 4) return
      e.preventDefault()
      if (e.type !== 'mouseup' || document.querySelector('.dialog')) return
      if (e.button === 3) goBack()
      else goForward()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (!e.altKey || document.querySelector('.dialog')) return
      if (e.key === 'ArrowLeft') goBack()
      else if (e.key === 'ArrowRight') goForward()
      else return
      e.preventDefault()
    }
    window.addEventListener('mousedown', onMouse)
    window.addEventListener('mouseup', onMouse)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onMouse)
      window.removeEventListener('mouseup', onMouse)
      window.removeEventListener('keydown', onKey)
    }
  }, [goBack, goForward])

  // Escape closes the details page, or clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || document.querySelector('.dialog')) return
      if (page) navigate(null)
      else setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [page, navigate])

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
  const collectionPickerGame = collectionPicker ? games.find((g) => g.id === collectionPicker) : undefined
  const sortLabel = SORT_OPTIONS.find((o) => o.key === prefs.sortKey)?.label ?? ''

  /** Ask before deleting several games; resolves true once they are deleted. */
  const deleteGames = (ids: string[]): Promise<boolean> =>
    new Promise((resolve) => setBulkDelete({ ids, done: resolve }))
  const bulkNames = bulkDelete ? games.filter((g) => bulkDelete.ids.includes(g.id)).map((g) => g.name) : []

  return (
    <div className="app window" data-card-size={settings.cardSize ?? 'medium'}>
      <TitleBar update={update} onRestart={restartToUpdate} />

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
          onSetAllPlatforms={(show) => setPrefs((p) => ({ ...p, hiddenPlatforms: show ? [] : PLATFORM_IDS.filter((id) => platformCounts.has(id)) }))}
          platformCounts={platformCounts}
          favorites={favorites}
          activeGameId={detailsGame?.id ?? null}
          onOpenGame={openGame}
          onAddGames={() => setAddOpen(true)}
          page={onSettingsPage ? 'settings' : onCollectionsPage ? 'collections' : page === null ? 'home' : 'game'}
          onHome={() => navigate(null)}
          onOpenCollections={() => navigate(COLLECTIONS_PAGE)}
          onOpenSettings={() => navigate(SETTINGS_PAGE)}
        />

        <main className="content sunken">
          {!loaded ? null : onSettingsPage ? (
            <SettingsPage
              settings={settings}
              games={games}
              update={update}
              onRestart={restartToUpdate}
              onChangeSettings={changeSettings}
              onDeleteGames={deleteGames}
              run={run}
            />
          ) : onCollectionsPage ? (
            <CollectionsPage
              collections={collections}
              games={games}
              openId={openCollectionId}
              onOpen={(id) => navigate(COLLECTION_PREFIX + id)}
              onBack={() => navigate(COLLECTIONS_PAGE)}
              onNew={() => setNameDialog({})}
              onRename={(c) => setNameDialog({ rename: c })}
              onDelete={setDeleteCollection}
              onRemoveGame={(c, gameId) =>
                void run('Could not update the collection', () =>
                  api.setGameCollections(
                    gameId,
                    collections.filter((x) => x.id !== c.id && x.gameIds.includes(gameId)).map((x) => x.id)
                  )
                )
              }
              filter={(list) => filterAndSort(list, { matcher, hiddenPlatforms, sortKey: prefs.sortKey, sortDir: prefs.sortDir })}
              selectedId={selectedId}
              running={running}
              onSelect={setSelectedId}
              onPlay={play}
              onStop={stop}
              onDetails={openGame}
            />
          ) : detailsGame ? (
            <GameDetails
              game={detailsGame}
              running={running.has(detailsGame.id)}
              onBack={() => setDetailsId(null)}
              onPlay={() => play(detailsGame.id)}
              onStop={() => stop(detailsGame.id)}
              fetching={fetching.has(detailsGame.id)}
              onOpenSettings={() => setSettingsId(detailsGame.id)}
              onToggleFavorite={() => run('Could not update favorites', () => api.updateGame(detailsGame.id, { favorite: !detailsGame.favorite }))}
              onAddToCollection={() => setCollectionPicker(detailsGame.id)}
              collectionCount={collections.filter((c) => c.gameIds.includes(detailsGame.id)).length}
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
              : onSettingsPage
                ? 'Settings'
                : onCollectionsPage
                  ? `${collections.length} collection${collections.length === 1 ? '' : 's'}`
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

      {collectionPickerGame && (
        <AddToCollectionDialog game={collectionPickerGame} collections={collections} onClose={() => setCollectionPicker(null)} />
      )}

      {nameDialog && (
        <CollectionNameDialog
          title={nameDialog.rename ? 'Rename collection' : 'New collection'}
          initial={nameDialog.rename?.name}
          confirmLabel={nameDialog.rename ? 'Rename' : 'Create'}
          onClose={() => setNameDialog(null)}
          onSubmit={async (name) => {
            if (nameDialog.rename) await api.renameCollection(nameDialog.rename.id, name)
            else navigate(COLLECTION_PREFIX + (await api.createCollection(name)).id)
          }}
        />
      )}

      {deleteCollection && (
        <MessageBox
          title="Delete collection"
          kind="warning"
          danger
          confirmLabel="Delete"
          onClose={() => setDeleteCollection(null)}
          onConfirm={async () => {
            const c = deleteCollection
            setDeleteCollection(null)
            await run('Could not delete the collection', async () => {
              await api.deleteCollection(c.id)
              navigate(COLLECTIONS_PAGE)
            })
          }}
        >
          Delete the collection <b>{deleteCollection.name}</b>?
          <br />
          Only the collection is deleted. Its games stay in your library.
        </MessageBox>
      )}

      {bulkDelete && (
        <MessageBox
          title="Delete games"
          kind="warning"
          danger
          confirmLabel={bulkNames.length === games.length ? 'Delete all' : 'Delete'}
          onClose={() => {
            bulkDelete.done(false)
            setBulkDelete(null)
          }}
          onConfirm={async () => {
            const { ids, done } = bulkDelete
            setBulkDelete(null)
            let ok = true
            await run('Could not delete games', async () => {
              try {
                await api.removeGames(ids)
              } catch (err) {
                ok = false
                throw err
              }
            })
            done(ok)
          }}
        >
          {bulkNames.length === games.length ? (
            <>
              Delete <b>all {games.length} games</b> from your library?
            </>
          ) : bulkNames.length === 1 ? (
            <>
              Delete <b>{bulkNames[0]}</b> from your library?
            </>
          ) : (
            <>
              Delete these <b>{bulkNames.length} games</b> from your library?
              <span className="delete-confirm-list">
                {bulkNames.slice(0, 8).join(', ')}
                {bulkNames.length > 8 ? `, and ${bulkNames.length - 8} more` : ''}
              </span>
            </>
          )}
          <br />
          The games stay installed; their library entries, play time and images are deleted. A backup of the library is saved first.
        </MessageBox>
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

      {confirmRestart && (
        <MessageBox
          title="Restart to update"
          kind="warning"
          confirmLabel="Restart now"
          onClose={() => setConfirmRestart(false)}
          onConfirm={() => {
            setConfirmRestart(false)
            api.installUpdate()
          }}
        >
          {running.size === 1 ? 'A game is' : `${running.size} games are`} still running. Restarting now won't record
          {running.size === 1 ? ' its' : ' their'} play time for this session.
          <br />
          The update also installs by itself the next time you close Game Library.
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
