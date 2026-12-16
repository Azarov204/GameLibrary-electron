import { useState } from 'react'
import { errorMessage } from '../lib/format'
import { Button, Dialog } from './win95'

interface Props {
  steamGridDbKey: string
  onClose: () => void
  onSaved: (key: string) => void
}

/** App-wide options. For now: the optional SteamGridDB API key used as the second artwork source. */
export function OptionsDialog({ steamGridDbKey, onClose, onSaved }: Props): JSX.Element {
  const [key, setKey] = useState(steamGridDbKey)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = key.trim() !== steamGridDbKey

  const save = async (): Promise<void> => {
    if (!dirty) return onClose()
    setSaving(true)
    setError(null)
    try {
      const settings = await window.api.setSettings({ steamGridDbKey: key.trim() })
      onSaved(settings.steamGridDbKey ?? '')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      title="Options"
      onClose={onClose}
      width={560}
      busy={saving}
      footer={
        <>
          <Button variant="primary" disabled={saving} onClick={() => void save()}>
            {saving ? 'Checking...' : 'OK'}
          </Button>
          <Button disabled={saving} onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="settings-section">
        <div>
          <div className="settings-row-title">Artwork</div>
          <div className="settings-row-text">
            Icons, logos, heroes and covers come from Steam first. For games Steam has no artwork for, SteamGridDB is
            tried next. It needs a free API key: sign in at steamgriddb.com, then open Preferences &gt; API.
          </div>
        </div>
        <div className="form">
          <label htmlFor="opt-sgdb">API key</label>
          <input
            id="opt-sgdb"
            className={`field sunken ${error ? 'field-error' : ''}`}
            type="password"
            value={key}
            spellCheck={false}
            autoComplete="off"
            disabled={saving}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void save()}
          />
        </div>
        <div className="button-row-left">
          <Button disabled={saving} onClick={() => window.api.openSteamGridDbKeyPage()}>
            Get a key...
          </Button>
          {key && (
            <Button disabled={saving} onClick={() => setKey('')}>
              Clear key
            </Button>
          )}
        </div>
        {error && <div className="settings-error">{error}</div>}
      </div>
    </Dialog>
  )
}
