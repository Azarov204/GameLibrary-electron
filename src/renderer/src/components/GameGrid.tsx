import type { MouseEvent } from 'react'
import type { Game } from '@shared/types'
import { CoverArt } from './GameArt'
import { Button } from './win95'

interface GridProps {
  games: Game[]
  totalCount: number
  selectedId: string | null
  running: Set<string>
  onSelect: (id: string | null) => void
  onPlay: (id: string) => void
  onStop: (id: string) => void
  onDetails: (id: string) => void
  onAddGames: () => void
  /** An extra button on the selected card, e.g. "Remove" inside a collection. */
  extraAction?: ExtraAction
}

interface ExtraAction {
  label: string
  title?: string
  onClick: (id: string) => void
}

export function GameGrid(props: GridProps): JSX.Element {
  if (props.totalCount === 0) {
    return (
      <div className="empty-state">
        <div className="empty-box raised">
          <h2>Your library is empty</h2>
          <p>Add a game executable, or point me at a folder and I'll find the games in it.</p>
          <Button variant="primary" onClick={props.onAddGames}>
            + Add games...
          </Button>
        </div>
      </div>
    )
  }
  if (props.games.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-box raised">
          <h2>No matches</h2>
          <p>No games match the current search and launcher filters.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="grid" onClick={() => props.onSelect(null)}>
      {props.games.map((game) => (
        <GameCard
          key={game.id}
          game={game}
          selected={game.id === props.selectedId}
          running={props.running.has(game.id)}
          onSelect={() => props.onSelect(game.id)}
          onPlay={() => props.onPlay(game.id)}
          onStop={() => props.onStop(game.id)}
          onDetails={() => props.onDetails(game.id)}
          onClose={() => props.onSelect(null)}
          extraAction={props.extraAction}
        />
      ))}
    </div>
  )
}

interface CardProps {
  game: Game
  selected: boolean
  running: boolean
  onSelect: () => void
  onPlay: () => void
  onStop: () => void
  onDetails: () => void
  onClose: () => void
  extraAction?: ExtraAction
}

function GameCard({ game, selected, running, onSelect, onPlay, onStop, onDetails, onClose, extraAction }: CardProps): JSX.Element {
  const act = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  return (
    <div
      className={`card raised ${selected ? 'selected' : ''}`}
      tabIndex={0}
      // Clicking a selected card again (anywhere but its buttons) closes it.
      onClick={act(selected ? onClose : onSelect)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (selected) onClose()
          else onSelect()
        }
      }}
      aria-label={game.name}
      aria-pressed={selected}
    >
      <div className="card-art sunken">
        <CoverArt game={game} />
        {running && <span className="running-badge">● Running</span>}
        {selected && (
          <div className="card-overlay">
            {running ? (
              <Button variant="danger" onClick={act(onStop)}>
                ■ Stop
              </Button>
            ) : (
              <Button variant="primary" onClick={act(onPlay)}>
                ▶ Play
              </Button>
            )}
            <Button onClick={act(onDetails)}>Details</Button>
            {extraAction && (
              <Button title={extraAction.title} onClick={act(() => extraAction.onClick(game.id))}>
                {extraAction.label}
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="card-title" title={game.name}>
        {game.name}
      </div>
    </div>
  )
}
