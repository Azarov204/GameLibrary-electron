import { AppIcon, CloseGlyph, MaximizeGlyph, MinimizeGlyph, TitleButton } from './win95'

/** Theme and app options live on the Settings page; the title bar only has the window controls. */
export function TitleBar(): JSX.Element {
  const control = window.api.windowControl
  return (
    <header className="titlebar app-titlebar" onDoubleClick={() => control('maximize')}>
      <span className="titlebar-icon">
        <AppIcon />
      </span>
      <span className="titlebar-text">Game Library</span>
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
