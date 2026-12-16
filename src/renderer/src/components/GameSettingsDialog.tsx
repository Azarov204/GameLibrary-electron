import { useState } from 'react'
import type { Game, ImageKind, PlatformId } from '@shared/types'
import { IMAGE_FIELD, IMAGE_KINDS, PLATFORMS, imageUrl } from '@shared/types'
import { Button, Dialog } from './win95'

type Section = 'general' | 'locations' | 'customization'

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'locations', label: 'Locations' },
  { id: 'customization', label: 'Customization' }
]

const IMAGE_LABELS: Record<ImageKind, string> = { icon: 'Icon', logo: 'Logo', hero: 'Hero', cover: 'Cover' }

interface Props {
  game: Game
  fetching: boolean
  onClose: () => void
  onRemove: () => void
  /** Runs an action, showing an error box if it fails. */
  run: (title: string, action: () => Promise<unknown>) => Promise<void>
}

export function GameSettingsDialog({ game, fetching, onClose, onRemove, run }: Props): JSX.Element {
  const api = window.api
  const [section, setSection] = useState<Section>('general')
  const [name, setName] = useState(game.name)
  const [platform, setPlatform] = useState<PlatformId>(game.platform)
  const [busy, setBusy] = useState<string | null>(null)

  const dirty = name.trim() !== game.name || platform !== game.platform
  const nameValid = name.trim().length > 0

  const applyGeneral = async (): Promise<boolean> => {
    if (!dirty) return true
    if (!nameValid) return false
    let ok = true
    await run('Could not save changes', async () => {
      try {
        await api.updateGame(game.id, { name: name.trim(), platform })
      } catch (err) {
        ok = false
        throw err
      }
    })
    return ok
  }

  /** Run a button's action with that button showing a busy state. */
  const act = async (key: string, title: string, action: () => Promise<unknown>): Promise<void> => {
    setBusy(key)
    try {
      await run(title, action)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog
      title={`${game.name} Settings`}
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button
            variant="primary"
            disabled={!nameValid}
            onClick={async () => {
              if (await applyGeneral()) onClose()
            }}
          >
            OK
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button disabled={!dirty || !nameValid} onClick={() => void applyGeneral()}>
            Apply
          </Button>
        </>
      }
    >
      <div className="tabs" role="tablist">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            className={`tab ${section === s.id ? 'active' : ''}`}
            onClick={() => setSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="tab-panel raised">
        {section === 'general' && (
          <div className="settings-section">
            <div className="form">
              <label htmlFor="gs-name">Name</label>
              <input
                id="gs-name"
                className={`field sunken ${nameValid ? '' : 'field-error'}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <label htmlFor="gs-platform">Launcher</label>
              <select
                id="gs-platform"
                className="field sunken"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-divider" />

            <div className="settings-row">
              <div>
                <div className="settings-row-title">Game details</div>
                <div className="settings-row-text">Look the game up again by its name (Steam, or PCGamingWiki and Wikipedia for games not on Steam) and replace its details.</div>
              </div>
              <Button
                disabled={fetching || busy === 'refresh' || dirty}
                title={dirty ? 'Apply your changes first' : undefined}
                onClick={() => act('refresh', 'Could not fetch details', () => api.refreshMetadata(game.id))}
              >
                {fetching || busy === 'refresh' ? 'Fetching...' : 'Fetch details'}
              </Button>
            </div>

            <div className="settings-row">
              <div>
                <div className="settings-row-title">Remove from library</div>
                <div className="settings-row-text">The game stays installed. Its play time and images are removed.</div>
              </div>
              <Button variant="danger" onClick={onRemove}>
                Remove...
              </Button>
            </div>
          </div>
        )}

        {section === 'locations' && (
          <div className="settings-section">
            <div className="location">
              <div className="settings-row-title">Executable</div>
              <code className="path sunken" title={game.executablePath || undefined}>
                {game.executablePath || 'Not set'}
              </code>
              <div className="button-row-left">
                <Button
                  onClick={() =>
                    act('exe', 'Could not change the executable', async () => {
                      const path = await api.pickExecutable()
                      if (path) await api.updateGame(game.id, { executablePath: path })
                    })
                  }
                >
                  Change...
                </Button>
                <Button disabled={!game.executablePath} onClick={() => act('exe-open', 'Could not open folder', () => api.showInFolder(game.id))}>
                  Open folder
                </Button>
                <Button disabled={!game.executablePath} onClick={() => act('exe-clear', 'Could not clear', () => api.updateGame(game.id, { executablePath: '' }))}>
                  Clear
                </Button>
              </div>
            </div>

            <div className="location">
              <div className="settings-row-title">Save files</div>
              <code className="path sunken" title={game.saveFolder}>
                {game.saveFolder ?? (fetching ? 'Looking up...' : 'Not found')}
              </code>
              <div className="button-row-left">
                <Button
                  variant="primary"
                  disabled={!game.saveFolder}
                  onClick={() => act('save-open', 'Could not open save folder', () => api.openSaveFolder(game.id))}
                >
                  Open save folder
                </Button>
                <Button
                  onClick={() =>
                    act('save-pick', 'Could not change the save folder', async () => {
                      const path = await api.pickFolder(`Choose where ${game.name} keeps its save files`)
                      if (path) await api.updateGame(game.id, { saveFolder: path })
                    })
                  }
                >
                  Change...
                </Button>
                <Button
                  disabled={busy === 'save-find' || fetching}
                  onClick={() => act('save-find', 'Save folder not found', () => api.findSaveFolder(game.id))}
                >
                  {busy === 'save-find' ? 'Searching...' : 'Find automatically'}
                </Button>
                <Button disabled={!game.saveFolder} onClick={() => act('save-clear', 'Could not clear', () => api.updateGame(game.id, { saveFolder: '' }))}>
                  Clear
                </Button>
              </div>
            </div>
          </div>
        )}

        {section === 'customization' && <Customization game={game} busy={busy} act={act} />}
      </div>
    </Dialog>
  )
}

function Customization({
  game,
  busy,
  act
}: {
  game: Game
  busy: string | null
  act: (key: string, title: string, action: () => Promise<unknown>) => Promise<void>
}): JSX.Element {
  const api = window.api
  const [kind, setKind] = useState<ImageKind>('icon')
  const file = game[IMAGE_FIELD[kind]]
  const label = IMAGE_LABELS[kind].toLowerCase()
  const choose = (): Promise<void> => act(`pick-${kind}`, 'Could not set image', () => api.setGameImage(game.id, kind))

  return (
    <div className="settings-section">
      <div className="tabs tabs-small" role="tablist">
        {IMAGE_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={`tab ${kind === k ? 'active' : ''}`}
            onClick={() => setKind(k)}
          >
            {IMAGE_LABELS[k]}
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`image-preview sunken preview-${kind}`}
        onClick={choose}
        title={`Click to choose your own ${label} image`}
      >
        {file ? (
          <img src={imageUrl(file)} alt={`${game.name} ${label}`} draggable={false} />
        ) : (
          <span className="image-preview-empty">No {label} image. Click to choose one.</span>
        )}
      </button>

      <div className="button-row-left">
        <Button onClick={choose}>Choose image...</Button>
        <Button
          disabled={busy === `fetch-${kind}`}
          onClick={() => act(`fetch-${kind}`, 'Could not fetch image', () => api.fetchGameImage(game.id, kind))}
        >
          {busy === `fetch-${kind}` ? 'Fetching...' : 'Fetch image'}
        </Button>
        <Button disabled={!file} onClick={() => act(`clear-${kind}`, 'Could not remove image', () => api.clearGameImage(game.id, kind))}>
          Remove
        </Button>
      </div>
    </div>
  )
}
