import type { ThemeMode } from '@shared/types'
import { AppIcon, CloseGlyph, MaximizeGlyph, MinimizeGlyph, TitleButton } from './win95'

interface Props {
  theme: ThemeMode
  onToggleTheme: () => void
  onOpenOptions: () => void
}

export function TitleBar({ theme, onToggleTheme, onOpenOptions }: Props): JSX.Element {
  const control = window.api.windowControl
  return (
    <header className="titlebar app-titlebar" onDoubleClick={() => control('maximize')}>
      <span className="titlebar-icon">
        <AppIcon />
      </span>
      <span className="titlebar-text">Game Library</span>
      <div className="titlebar-buttons">
        <button
          type="button"
          className="title-btn theme-btn"
          onClick={onOpenOptions}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Options"
        >
          ⚙ Options
        </button>
        <span className="titlebar-gap-sm" />
        <button
          type="button"
          className="title-btn theme-btn"
          onClick={onToggleTheme}
          onDoubleClick={(e) => e.stopPropagation()}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? '☀ Light' : '☾ Dark'}
        </button>
        <span className="titlebar-gap" />
        <TitleButton label="Minimize" onClick={() => control('minimize')}>
          <MinimizeGlyph />
        </TitleButton>
        <TitleButton label="Maximize" onClick={() => control('maximize')}>
          <MaximizeGlyph />
        </TitleButton>
        <span className="titlebar-gap-sm" />
        <TitleButton label="Close" onClick={() => control('close')}>
          <CloseGlyph />
        </TitleButton>
      </div>
    </header>
  )
}
