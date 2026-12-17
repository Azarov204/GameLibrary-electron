import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AppInfo, CardSize, Game, Settings, ThemeMode, UpdateState } from '@shared/types'
import { imageUrl, platformLabel } from '@shared/types'
import { errorMessage, formatRelativeDate, hueFromString } from '../lib/format'
import { Button } from './win95'

type Tab = 'appearance' | 'library' | 'artwork' | 'delete' | 'data'

const TABS: { id: Tab; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'library', label: 'Library' },
  { id: 'artwork', label: 'Artwork' },
  { id: 'delete', label: 'Delete games' },
  { id: 'data', label: 'Data & About' }
]

interface Props {
  settings: Settings
  games: Game[]
  update: UpdateState | null
  /** Restart and install the downloaded update (asks first if a game is running). */
  onRestart: () => void
  onChangeSettings: (patch: Partial<Settings>) => Promise<void>
  /** Asks for confirmation, then deletes. Resolves true if the games were deleted. */
  onDeleteGames: (ids: string[]) => Promise<boolean>
  /** Runs an action, showing an error box if it fails. */
  run: (title: string, action: () => Promise<unknown>) => Promise<void>
}

export function SettingsPage(props: Props): JSX.Element {
  const [tab, setTab] = useState<Tab>('appearance')
  return (
    <div className="settings-page">
      <div className="toolbar">
        <h2 className="page-title">Settings</h2>
      </div>
      <div className="settings-page-body">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="tab-panel raised settings-panel">
          {tab === 'appearance' && <AppearanceTab {...props} />}
          {tab === 'library' && <LibraryTab {...props} />}
          {tab === 'artwork' && <ArtworkTab {...props} />}
          {tab === 'delete' && <DeleteTab {...props} />}
          {tab === 'data' && <DataTab {...props} />}
        </div>
      </div>
    </div>
  )
}

/** A titled block inside a tab, with an optional description. */
function Section({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }): JSX.Element {
  return (
    <section className="settings-block">
      <div className="settings-row-title">{title}</div>
      {text && <div className="settings-row-text">{text}</div>}
      {children && <div className="settings-block-body">{children}</div>}
    </section>
  )
}

/** A row of buttons where exactly one is pressed, like radio buttons. */
function Choice<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }): JSX.Element {
  return (
    <div className="choice" role="radiogroup">
      {options.map((o) => (
        <Button key={o.id} role="radio" aria-checked={value === o.id} className={value === o.id ? 'pressed' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </Button>
      ))}
    </div>
  )
}

function AppearanceTab({ settings, onChangeSettings }: Props): JSX.Element {
  return (
    <div className="settings-section">
      <Section title="Theme" text="Light or dark colours for the whole app.">
        <Choice<ThemeMode>
          value={settings.theme}
          options={[
            { id: 'light', label: '☀ Light' },
            { id: 'dark', label: '☾ Dark' }
          ]}
          onChange={(theme) => void onChangeSettings({ theme })}
        />
      </Section>
      <div className="settings-divider" />
      <Section title="Card size" text="How big the game cards are in the library. The grid still fits as many per row as it can.">
        <Choice<CardSize>
          value={settings.cardSize ?? 'medium'}
          options={[
            { id: 'small', label: 'Small' },
            { id: 'medium', label: 'Medium' },
            { id: 'large', label: 'Large' }
          ]}
          onChange={(cardSize) => void onChangeSettings({ cardSize })}
        />
      </Section>
    </div>
  )
}

function LibraryTab({ settings, onChangeSettings, run }: Props): JSX.Element {
  const chooseFolder = (): Promise<void> =>
    run('Could not set the games folder', async () => {
      const folder = await window.api.pickFolder('Choose your games folder')
      if (folder) await onChangeSettings({ gamesFolder: folder })
    })
  return (
    <div className="settings-section">
      <Section
        title="Games folder"
        text="Where Add games starts browsing: for example the folder your games download or install to."
      >
        <input className="field sunken" readOnly value={settings.gamesFolder ?? 'Not set'} title={settings.gamesFolder} />
        <div className="button-row-left">
          <Button onClick={() => void chooseFolder()}>Change...</Button>
          <Button disabled={!settings.gamesFolder} onClick={() => void onChangeSettings({ gamesFolder: '' })}>
            Clear
          </Button>
        </div>
      </Section>
      <div className="settings-divider" />
      <Section title="When adding games">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.fetchOnAdd !== false}
            onChange={(e) => void onChangeSettings({ fetchOnAdd: e.target.checked })}
          />
          <span>Look up details and artwork automatically</span>
        </label>
      </Section>
      <Section title="When a game starts">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={!!settings.minimizeOnLaunch}
            onChange={(e) => void onChangeSettings({ minimizeOnLaunch: e.target.checked })}
          />
          <span>Minimize Game Library</span>
        </label>
      </Section>
    </div>
  )
}

function ArtworkTab({ settings, onChangeSettings, run }: Props): JSX.Element {
  const saved = settings.steamGridDbKey ?? ''
  const [key, setKey] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => setKey(saved), [saved])

  const saveKey = async (value: string): Promise<void> => {
    setSaving(true)
    setError(null)
    setStatus(null)
    try {
      await onChangeSettings({ steamGridDbKey: value.trim() })
      setStatus(value.trim() ? 'Key saved. Looking for missing artwork in the background.' : 'Key removed.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="settings-section">
      <Section
        title="Where artwork comes from"
        text="Steam first. Then SteamGridDB, if you add a key below. Games that aren't on Steam get their details and box art from PCGamingWiki and Wikipedia. Icons fall back to the game's executable."
      />
      <div className="settings-divider" />
      <Section
        title="SteamGridDB API key"
        text="Optional and free: sign in at steamgriddb.com, then open Preferences > API. Used for logos, heroes and covers Steam doesn't have."
      >
        <input
          className={`field sunken ${error ? 'field-error' : ''}`}
          type="password"
          aria-label="SteamGridDB API key"
          value={key}
          spellCheck={false}
          autoComplete="off"
          disabled={saving}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && key.trim() !== saved && void saveKey(key)}
        />
        <div className="button-row-left">
          <Button variant="primary" disabled={saving || key.trim() === saved} onClick={() => void saveKey(key)}>
            {saving ? 'Checking...' : 'Save key'}
          </Button>
          <Button disabled={saving} onClick={() => window.api.openSteamGridDbKeyPage()}>
            Get a key...
          </Button>
          <Button disabled={saving || !saved} onClick={() => void saveKey('')}>
            Remove key
          </Button>
        </div>
        {error && <div className="settings-error">{error}</div>}
        {status && <div className="settings-row-text">{status}</div>}
      </Section>
      <div className="settings-divider" />
      <Section title="Missing artwork" text="Look again for every game that is missing an icon, logo, hero or cover. Images you already have are kept.">
        <div className="button-row-left">
          <Button onClick={() => void run('Could not look up artwork', () => window.api.fillMissingArtwork())}>Look up missing artwork</Button>
        </div>
      </Section>
    </div>
  )
}

function DeleteTab({ games, onDeleteGames }: Props): JSX.Element {
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState('')
  const sorted = useMemo(
    () => [...games].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })),
    [games]
  )
  const shown = sorted.filter((g) => g.name.toLowerCase().includes(filter.trim().toLowerCase()))
  // Forget ticks for games that are gone.
  useEffect(() => {
    setChecked((c) => {
      const ids = new Set(games.map((g) => g.id))
      const next = new Set([...c].filter((id) => ids.has(id)))
      return next.size === c.size ? c : next
    })
  }, [games])

  const toggle = (id: string): void =>
    setChecked((c) => {
      const next = new Set(c)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const remove = async (ids: string[]): Promise<void> => {
    if (await onDeleteGames(ids)) setChecked(new Set())
  }

  return (
    <div className="settings-section delete-tab">
      <div className="settings-row-text">
        Deleting removes games from the library, with their play time and images. The games themselves stay installed. A backup of
        the library is saved first.
      </div>
      <div className="delete-toolbar">
        <input
          className="field sunken"
          type="search"
          placeholder="Filter games"
          aria-label="Filter games"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button disabled={shown.length === 0} onClick={() => setChecked((c) => new Set([...c, ...shown.map((g) => g.id)]))}>
          Select all
        </Button>
        <Button disabled={checked.size === 0} onClick={() => setChecked(new Set())}>
          Select none
        </Button>
      </div>
      <div className="delete-list sunken">
        {shown.length === 0 ? (
          <div className="fav-empty">{games.length === 0 ? 'Your library is empty.' : 'No games match.'}</div>
        ) : (
          shown.map((g) => (
            <label key={g.id} className={`delete-item ${checked.has(g.id) ? 'checked' : ''}`}>
              <span className="checkbox">
                <input type="checkbox" checked={checked.has(g.id)} onChange={() => toggle(g.id)} />
              </span>
              <GameIcon game={g} />
              <span className="delete-name">{g.name}</span>
              <span className="delete-launcher">{platformLabel(g.platform)}</span>
            </label>
          ))
        )}
      </div>
      <div className="button-row-left">
        <Button variant="danger" disabled={checked.size === 0} onClick={() => void remove([...checked])}>
          Delete selected ({checked.size})...
        </Button>
        <span className="toolbar-fill" />
        <Button disabled={games.length === 0} onClick={() => void remove(games.map((g) => g.id))}>
          Delete all games...
        </Button>
      </div>
    </div>
  )
}

function GameIcon({ game }: { game: Game }): JSX.Element {
  if (game.iconImage) return <img className="fav-icon" src={imageUrl(game.iconImage)} alt="" draggable={false} />
  return (
    <span className="fav-icon fav-icon-letter" style={{ background: `hsl(${hueFromString(game.name)} 60% 45%)` }}>
      {game.name.charAt(0).toUpperCase()}
    </span>
  )
}

function DataTab({ run, ...props }: Props): JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    void window.api.getAppInfo().then(setInfo)
  }, [])
  return (
    <div className="settings-section">
      <Section title="Data folder" text="Your library, its images and backups are kept here.">
        <input className="field sunken" readOnly value={info?.dataFolder ?? ''} title={info?.dataFolder} />
        <div className="button-row-left">
          <Button onClick={() => void run('Could not open folder', () => window.api.openDataFolder('data'))}>Open folder</Button>
        </div>
      </Section>
      <div className="settings-divider" />
      <Section
        title="Backups"
        text={
          info
            ? `${info.backupCount} backup${info.backupCount === 1 ? '' : 's'} kept (the latest 20). Last one: ${info.lastBackup ? formatRelativeDate(info.lastBackup) : 'none yet'}. One is saved automatically before games are deleted.`
            : 'Loading...'
        }
      >
        <div className="button-row-left">
          <Button onClick={() => void run('Could not back up', async () => setInfo(await window.api.backupNow()))}>Back up now</Button>
          <Button onClick={() => void run('Could not open folder', () => window.api.openDataFolder('backups'))}>Open backups folder</Button>
        </div>
      </Section>
      <div className="settings-divider" />
      <UpdatesSection {...props} run={run} />
      <div className="settings-divider" />
      <Section title="About">
        <div className="settings-row-text">
          Game Library {info?.version ?? ''} (Electron {info?.electron ?? ''})
        </div>
      </Section>
    </div>
  )
}

function updateStatusText(u: UpdateState): string {
  const checked = u.checkedAt ? ` Last checked ${formatRelativeDate(u.checkedAt).toLowerCase()}.` : ''
  switch (u.status) {
    case 'disabled':
      return 'Updates are checked in installed copies only, not while developing.'
    case 'idle':
      return 'Not checked yet.'
    case 'checking':
      return 'Checking for updates...'
    case 'up-to-date':
      return `Game Library is up to date.${checked}`
    case 'available':
      return u.canSelfUpdate
        ? `Version ${u.version} is available, but it couldn't be downloaded${u.error ? `: ${u.error}` : '.'} You can download it from its release page.`
        : `Version ${u.version} is available. This copy can't update itself, so download the new version from its release page.`
    case 'downloading':
      return `Downloading version ${u.version}... ${u.percent ?? 0}%`
    case 'ready':
      return `Version ${u.version} is ready. Restart to update now, or it installs the next time you close Game Library.`
    case 'error':
      return `Couldn't check for updates: ${u.error ?? 'unknown error'}`
  }
}

function UpdatesSection({ settings, update, onRestart, onChangeSettings, run }: Props): JSX.Element {
  const busy = update?.status === 'checking' || update?.status === 'downloading'
  const disabled = !update || update.status === 'disabled'
  return (
    <Section
      title="Updates"
      text={
        <>
          You have version <b>{update?.currentVersion ?? '...'}</b>. {update ? updateStatusText(update) : ''}
        </>
      }
    >
      <div className="button-row-left">
        {update?.status === 'ready' ? (
          <Button variant="primary" onClick={onRestart}>
            Restart to update
          </Button>
        ) : (
          <Button disabled={disabled || busy} onClick={() => void run('Could not check for updates', () => window.api.checkForUpdates())}>
            {update?.status === 'checking' ? 'Checking...' : 'Check for updates'}
          </Button>
        )}
        {update?.status === 'available' && (
          <Button variant="primary" onClick={() => window.api.openReleasePage()}>
            Download {update.version}...
          </Button>
        )}
        {(update?.status === 'ready' || update?.status === 'downloading') && (
          <Button onClick={() => window.api.openReleasePage()}>What's new...</Button>
        )}
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          disabled={disabled}
          checked={settings.autoUpdate !== false}
          onChange={(e) => void onChangeSettings({ autoUpdate: e.target.checked })}
        />
        <span>Check for updates automatically (at startup and every few hours)</span>
      </label>
    </Section>
  )
}
