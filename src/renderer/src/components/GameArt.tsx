import { useEffect, useState } from 'react'
import type { Game } from '@shared/types'
import { imageUrl } from '@shared/types'
import { hueFromString } from '../lib/format'

function ImageOr({ file, className, fallback }: { file?: string; className: string; fallback: JSX.Element }): JSX.Element {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [file])
  if (!file || failed) return fallback
  return <img className={className} src={imageUrl(file)} alt="" draggable={false} onError={() => setFailed(true)} />
}

/** Generated artwork for games without an image: a coloured gradient, the exe icon and the name. */
export function Placeholder({ game, large }: { game: Game; large?: boolean }): JSX.Element {
  const hue = hueFromString(game.name)
  return (
    <div
      className={`art-placeholder ${large ? 'large' : ''}`}
      style={{
        background: `linear-gradient(160deg, hsl(${hue} 70% 58%), hsl(${(hue + 50) % 360} 60% 32%))`
      }}
    >
      <div className="art-dither" />
      {game.iconImage && <img className="art-icon" src={imageUrl(game.iconImage)} alt="" draggable={false} />}
      <span className="art-name">{game.name}</span>
    </div>
  )
}

export function CoverArt({ game }: { game: Game }): JSX.Element {
  return <ImageOr file={game.coverImage} className="art-img" fallback={<Placeholder game={game} />} />
}

export function HeroArt({ game }: { game: Game }): JSX.Element {
  if (game.heroImage) return <ImageOr file={game.heroImage} className="hero-img" fallback={<Placeholder game={game} large />} />
  return <ImageOr file={game.coverImage} className="hero-img blurred" fallback={<Placeholder game={game} large />} />
}
