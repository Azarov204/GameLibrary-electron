import type { Game, PlatformId } from '@shared/types'
import { PLATFORMS, imageUrl } from '@shared/types'
import { hueFromString } from '../lib/format'
import { SORT_OPTIONS, type SortDir, type SortKey } from '../lib/library'
import { Button, GroupBox } from './win95'

interface SidebarProps {
  query: string
  onQueryChange: (q: string) => void
  queryError: string | null
  sortKey: SortKey
  sortDir: SortDir
  onSortChange: (key: SortKey, dir: SortDir) => void
  hiddenPlatforms: Set<PlatformId>
  onTogglePlatform: (id: PlatformId) => void
  onSetAllPlatforms: (visible: boolean) => void
  platformCounts: Map<PlatformId, number>
  favorites: Game[]
  activeGameId: string | null
  onOpenGame: (id: string) => void
  onAddGames: () => void
  /** Which page is showing, to highlight its button. */
  page: 'home' | 'collections' | 'settings' | 'game'
  onHome: () => void
  onOpenCollections: () => void
  onOpenSettings: () => void
}

function FavoriteIcon({ game }: { game: Game }): JSX.Element {
  if (game.iconImage) return <img className="fav-icon" src={imageUrl(game.iconImage)} alt="" draggable={false} />
  // No icon yet: a coloured tile with the first letter, matching the game's generated cover colour.
  return (
    <span className="fav-icon fav-icon-letter" style={{ background: `hsl(${hueFromString(game.name)} 60% 45%)` }}>
      {game.name.charAt(0).toUpperCase()}
    </span>
  )
}

/** 16x16 pixel house. */
function HomeIcon(): JSX.Element {
  return (
    <svg className="nav-icon" width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden>
      <path fill="currentColor" d="M7 1h2v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v6H9v-4H7v4H3V9H1V7h1V6h1V5h1V4h1V3h1V2h1z" />
    </svg>
  )
}

/** 16x16 pixel folder. */
function FolderIcon(): JSX.Element {
  return (
    <svg className="nav-icon" width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d="M0 2h6v1h1v1h9v10H0zM1 6v7h14V6z" />
    </svg>
  )
}

/** 16x16 pixel cog. */
function GearIcon(): JSX.Element {
  return (
    <svg className="nav-icon" width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M7 0h2v2h2V1h2v2h-1v2h2v2h2v2h-2v2h-2v2h1v2h-2v-1H9v2H7v-2H5v1H3v-2h1v-2H2V9H0V7h2V5h2V3H3V1h2v1h2zM7 6h2v1h1v2H9v1H7V9H6V7h1z"
      />
    </svg>
  )
}

export function Sidebar(props: SidebarProps): JSX.Element {
  const { sortKey, sortDir, hiddenPlatforms, platformCounts } = props
  // Only launchers that have games; one appears as soon as a game with it is added.
  const usedPlatforms = PLATFORMS.filter((p) => (platformCounts.get(p.id) ?? 0) > 0)

  const chooseSort = (key: SortKey): void => {
    if (key === sortKey) props.onSortChange(key, sortDir === 'asc' ? 'desc' : 'asc')
    else props.onSortChange(key, SORT_OPTIONS.find((o) => o.key === key)!.defaultDir)
  }

  return (
    <aside className="sidebar">
      <nav className="nav-buttons">
        <Button className={`nav-btn ${props.page === 'home' ? 'pressed' : ''}`} aria-current={props.page === 'home' ? 'page' : undefined} onClick={props.onHome}>
          <HomeIcon /> Home
        </Button>
        <Button
          className={`nav-btn ${props.page === 'collections' ? 'pressed' : ''}`}
          aria-current={props.page === 'collections' ? 'page' : undefined}
          onClick={props.onOpenCollections}
        >
          <FolderIcon /> Collections
        </Button>
        <Button
          className={`nav-btn ${props.page === 'settings' ? 'pressed' : ''}`}
          aria-current={props.page === 'settings' ? 'page' : undefined}
          onClick={props.onOpenSettings}
        >
          <GearIcon /> Settings
        </Button>
      </nav>

      <GroupBox label="Search">
        <input
          className={`field sunken ${props.queryError ? 'field-error' : ''}`}
          type="search"
          aria-label="Search games"
          placeholder="Filter Library"
          title={props.queryError ? `Invalid regex (${props.queryError}), matching as plain text` : undefined}
          value={props.query}
          spellCheck={false}
          onChange={(e) => props.onQueryChange(e.target.value)}
        />
      </GroupBox>

      <GroupBox label="Sort by">
        <table className="table sunken">
          <tbody>
            {SORT_OPTIONS.map((opt) => {
              const active = opt.key === sortKey
              return (
                <tr
                  key={opt.key}
                  className={active ? 'row-selected' : ''}
                  onClick={() => chooseSort(opt.key)}
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && chooseSort(opt.key)}
                  title={active ? 'Click again to reverse the order' : undefined}
                >
                  <td>{opt.label}</td>
                  <td className="cell-right">{active ? (sortDir === 'asc' ? '▲' : '▼') : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </GroupBox>

      <GroupBox label="Launchers">
        <table className="table sunken">
          <tbody>
            {usedPlatforms.length === 0 && (
              <tr className="row-muted">
                <td>No games yet.</td>
              </tr>
            )}
            {usedPlatforms.map((p) => {
              const count = platformCounts.get(p.id) ?? 0
              return (
                <tr key={p.id}>
                  <td>
                    <label className="checkbox">
                      <input type="checkbox" checked={!hiddenPlatforms.has(p.id)} onChange={() => props.onTogglePlatform(p.id)} />
                      <span>{p.label}</span>
                    </label>
                  </td>
                  <td className="cell-right cell-count">{count}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="button-row">
          <Button onClick={() => props.onSetAllPlatforms(true)}>All</Button>
          <Button onClick={() => props.onSetAllPlatforms(false)}>None</Button>
        </div>
      </GroupBox>

      <GroupBox label="Favorites" className="grow favorites">
        <div className="fav-list sunken">
          {props.favorites.length === 0 ? (
            <div className="fav-empty">No favorites yet.</div>
          ) : (
            props.favorites.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`fav-item ${g.id === props.activeGameId ? 'active' : ''}`}
                onClick={() => props.onOpenGame(g.id)}
                title={g.name}
              >
                <FavoriteIcon game={g} />
                <span className="fav-name">{g.name}</span>
              </button>
            ))
          )}
        </div>
      </GroupBox>

      <Button variant="primary" className="add-games-btn" onClick={props.onAddGames}>
        <span className="plus">+</span> Add games...
      </Button>
    </aside>
  )
}
