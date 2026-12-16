import type { Collection, Game } from '@shared/types'
import { CoverArt } from './GameArt'
import { GameGrid } from './GameGrid'
import { Button } from './win95'

interface Props {
  collections: Collection[]
  games: Game[]
  /** The collection being viewed, or null for the list of collections. */
  openId: string | null
  onOpen: (id: string) => void
  onBack: () => void
  onNew: () => void
  onRename: (c: Collection) => void
  onDelete: (c: Collection) => void
  onRemoveGame: (c: Collection, gameId: string) => void
  /** Applies the sidebar's search, launcher filter and sort. */
  filter: (games: Game[]) => Game[]
  // Card actions, as on the home page.
  selectedId: string | null
  running: Set<string>
  onSelect: (id: string | null) => void
  onPlay: (id: string) => void
  onStop: (id: string) => void
  onDetails: (id: string) => void
}

const byName = (a: Collection, b: Collection): number =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

export function CollectionsPage(props: Props): JSX.Element {
  const open = props.openId ? props.collections.find((c) => c.id === props.openId) : undefined
  return open ? <CollectionView {...props} collection={open} /> : <CollectionList {...props} />
}

function CollectionList({ collections, games, onOpen, onNew }: Props): JSX.Element {
  const byId = new Map(games.map((g) => [g.id, g]))
  return (
    <div className="settings-page">
      <div className="toolbar">
        <h2 className="page-title">Collections</h2>
        <span className="toolbar-fill" />
        <Button onClick={onNew}>+ New collection</Button>
      </div>
      {collections.length === 0 ? (
        <div className="empty-state">
          <div className="empty-box raised">
            <h2>No collections yet</h2>
            <p>
              Collections group games however you like: genres, a backlog, games to play with friends. A game can be in several.
              Create one here, or use <b>Add to collection</b> on a game's page.
            </p>
            <Button variant="primary" onClick={onNew}>
              + New collection
            </Button>
          </div>
        </div>
      ) : (
        <div className="collection-grid">
          {[...collections].sort(byName).map((c) => {
            const members = c.gameIds.map((id) => byId.get(id)).filter((g): g is Game => !!g)
            return (
              <button key={c.id} type="button" className="collection-tile raised" onClick={() => onOpen(c.id)} title={c.name}>
                <div className="collection-mosaic sunken">
                  {members.length === 0 ? (
                    <span className="collection-empty">Empty</span>
                  ) : (
                    members.slice(0, 4).map((g) => (
                      <div key={g.id} className={`mosaic-cell ${members.length === 1 ? 'only' : ''}`}>
                        <CoverArt game={g} />
                      </div>
                    ))
                  )}
                </div>
                <div className="collection-name">{c.name}</div>
                <div className="collection-count">
                  {members.length} game{members.length === 1 ? '' : 's'}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CollectionView(props: Props & { collection: Collection }): JSX.Element {
  const { collection, games } = props
  const byId = new Map(games.map((g) => [g.id, g]))
  const members = collection.gameIds.map((id) => byId.get(id)).filter((g): g is Game => !!g)
  const shown = props.filter(members)
  return (
    <div className="settings-page">
      <div className="toolbar">
        <Button onClick={props.onBack}>◀ Collections</Button>
        <span className="toolbar-sep" />
        <h2 className="page-title">{collection.name}</h2>
        <span className="collection-count">
          {members.length} game{members.length === 1 ? '' : 's'}
        </span>
        <span className="toolbar-fill" />
        <Button onClick={() => props.onRename(collection)}>Rename</Button>
        <Button onClick={() => props.onDelete(collection)}>Delete collection</Button>
      </div>
      <div className="collection-body">
        {members.length === 0 ? (
          <div className="empty-state">
            <div className="empty-box raised">
              <h2>This collection is empty</h2>
              <p>
                Open a game and use <b>Add to collection</b> to put it here.
              </p>
            </div>
          </div>
        ) : (
          <GameGrid
            games={shown}
            totalCount={members.length}
            selectedId={props.selectedId}
            running={props.running}
            onSelect={props.onSelect}
            onPlay={props.onPlay}
            onStop={props.onStop}
            onDetails={props.onDetails}
            onAddGames={() => undefined}
            extraAction={{ label: 'Remove', title: `Remove from ${collection.name}`, onClick: (id) => props.onRemoveGame(collection, id) }}
          />
        )}
      </div>
    </div>
  )
}
