import type { UpdateState } from '@shared/types'
import { AppIcon, CloseGlyph, MaximizeGlyph, MinimizeGlyph, TitleButton } from './win95'

interface Props {
  update: UpdateState | null
  onRestart: () => void
}

/** Theme and app options live on the Settings page; the title bar has the window controls and update notices. */
export function TitleBar({ update, onRestart }: Props): JSX.Element {
  const control = window.api.windowControl
  return (
    <header className="titlebar app-titlebar" onDoubleClick={() => control('maximize')}>
      <span className="titlebar-icon">
        <AppIcon />
      </span>
      <span className="titlebar-text">Game Library</span>
      <UpdateNotice update={update} onRestart={onRestart} />
      <div className="titlebar-buttons">
        <TitleButton label="Minimize" onClick={() => control('minimize')}>
          <MinimizeGlyph />
        </TitleButton>
        <TitleButton label="Maximize" onClick={() => control('maximize')}>
          <MaximizeGlyph />
        </TitleButton>
        <TitleButton label="Close" onClick={() => control('close')}>
          <CloseGlyph />
        </TitleButton>
      </div>
    </header>
  )
}

/** Shown only while there is something to say: an update downloading, ready, or available to download. */
function UpdateNotice({ update, onRestart }: Props): JSX.Element | null {
  if (!update?.version) return null
  const stop = (e: React.MouseEvent): void => e.stopPropagation()

  if (update.status === 'downloading') {
    return (
      <span className="update-pill busy" title={`Downloading Game Library ${update.version}`} onDoubleClick={stop}>
        ⬇ Downloading update… {update.percent ?? 0}%
      </span>
    )
  }
  if (update.status === 'ready') {
    return (
      <button
        type="button"
        className="update-pill ready"
        title={`Game Library ${update.version} is ready. It also installs when you close the app.`}
        onClick={onRestart}
        onDoubleClick={stop}
      >
        ⟳ Restart to update to {update.version}
      </button>
    )
  }
  if (update.status === 'available') {
    return (
      <button
        type="button"
        className="update-pill"
        title="Open the download page"
        onClick={() => window.api.openReleasePage()}
        onDoubleClick={stop}
      >
        ★ Version {update.version} is available
      </button>
    )
  }
  return null
}
