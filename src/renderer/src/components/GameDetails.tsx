import { useEffect, useState, type ReactNode } from 'react'
import type { Game } from '@shared/types'
import { imageUrl, platformLabel } from '@shared/types'
import { formatDate, formatPlayTime, formatRelativeDate } from '../lib/format'
import { HeroArt } from './GameArt'
import { Button, GroupBox, ProgressBar } from './win95'

interface DetailsProps {
  game: Game
  running: boolean
  fetching: boolean
  onBack: () => void
  onPlay: () => void
  onStop: () => void
  onOpenSettings: () => void
  onToggleFavorite: () => void
  onAddToCollection: () => void
  /** How many collections the game is in. */
  collectionCount: number
}

export function GameDetails(props: DetailsProps): JSX.Element {
  const { game, running, fetching } = props
  const ach = game.achievements
  const unknown = fetching ? 'Looking up...' : 'Unknown'

  const rows: [string, ReactNode][] = [
    ['Launcher', platformLabel(game.platform)],
    ['Developer', game.developer ?? unknown],
    ['Publisher', game.publisher ?? unknown],
    ['Release date', game.releaseDate ? formatDate(game.releaseDate) : unknown],
    ['Genres', game.genres?.length ? game.genres.join(', ') : unknown],
    ['Play time', formatPlayTime(game.playTimeSeconds)],
    ['Last played', formatRelativeDate(game.lastPlayed)],
    [
      'Achievements',
      !ach ? (
        unknown
      ) : ach.unlocked === undefined ? (
        `${ach.total} available`
      ) : (
        <div className="achievements">
          <ProgressBar value={(ach.unlocked / ach.total) * 100} />
          <span>
            {ach.unlocked} / {ach.total}
          </span>
        </div>
      )
    ],
    ['Added', formatRelativeDate(game.addedAt)]
  ]

  return (
    <div className="details">
      <div className="toolbar">
        <Button onClick={props.onBack}>◀ Library</Button>
        <span className="toolbar-sep" />
        {running ? (
          <Button variant="danger" onClick={props.onStop}>
            ■ Stop
          </Button>
        ) : (
          <Button variant="primary" onClick={props.onPlay}>
            ▶ Play
          </Button>
        )}
        <span className="toolbar-fill" />
        <Button
          onClick={props.onAddToCollection}
          title={props.collectionCount ? `In ${props.collectionCount} collection${props.collectionCount === 1 ? '' : 's'}` : undefined}
        >
          + Add to collection{props.collectionCount ? ` (${props.collectionCount})` : ''}
        </Button>
        <Button onClick={props.onOpenSettings}>⚙ Settings...</Button>
      </div>

      <div className="details-scroll">
        <div className="hero sunken">
          <HeroArt game={game} />
          <div className="hero-shade" />
          <div className="hero-caption">
            <HeroTitle game={game} />
            {running && <span className="hero-running">● Running now</span>}
          </div>
          <span className="hero-platform raised">{platformLabel(game.platform)}</span>
          <button
            type="button"
            className={`heart-btn raised ${game.favorite ? 'on' : ''}`}
            aria-pressed={!!game.favorite}
            title={game.favorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={props.onToggleFavorite}
          >
            <HeartIcon filled={!!game.favorite} />
          </button>
        </div>

        <div className="details-columns">
          <GroupBox label="About" className="details-about">
            {game.description ? (
              <p className="description">{game.description}</p>
            ) : (
              <p className="description muted">
                {fetching ? 'Looking up this game...' : 'No description found.'}
              </p>
            )}
          </GroupBox>

          <GroupBox label="Information" className="details-info">
            <table className="info-table">
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th>{label}</th>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GroupBox>
        </div>
      </div>
    </div>
  )
}

/** The game's logo when we have one, otherwise its name. */
function HeroTitle({ game }: { game: Game }): JSX.Element {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [game.logoImage])
  if (game.logoImage && !failed) {
    return <img className="hero-logo" src={imageUrl(game.logoImage)} alt={game.name} draggable={false} onError={() => setFailed(true)} />
  }
  return <h1>{game.name}</h1>
}

/** 11x9 pixel heart: a dark outline with a fill that turns red when it's a favorite. */
function HeartIcon({ filled }: { filled: boolean }): JSX.Element {
  return (
    <svg width="22" height="18" viewBox="0 0 11 9" shapeRendering="crispEdges" aria-hidden>
      <path
        className="heart-outline"
        d="M1 0h3v1h-3zM7 0h3v1h-3zM0 1h5v1h-5zM6 1h5v1h-5zM0 2h11v2h-11zM1 4h9v1h-9zM2 5h7v1h-7zM3 6h5v1h-5zM4 7h3v1h-3zM5 8h1v1h-1z"
      />
      <path
        className={filled ? 'heart-fill on' : 'heart-fill'}
        d="M1 1h3v1h-3zM7 1h3v1h-3zM1 2h9v2h-9zM2 4h7v1h-7zM3 5h5v1h-5zM4 6h3v1h-3zM5 7h1v1h-1z"
      />
    </svg>
  )
}
