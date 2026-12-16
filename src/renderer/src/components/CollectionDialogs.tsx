import { useState } from 'react'
import type { Collection, Game } from '@shared/types'
import { errorMessage } from '../lib/format'
import { Button, Dialog } from './win95'

const byName = (a: Collection, b: Collection): number =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

interface PickerProps {
  game: Game
  collections: Collection[]
  onClose: () => void
}

/**
 * Tick the collections a game belongs to. With no collections yet, it asks for a name for the first one.
 * New collections are created straight away and come ticked.
 */
export function AddToCollectionDialog({ game, collections, onClose }: PickerProps): JSX.Element {
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(collections.filter((c) => c.gameIds.includes(game.id)).map((c) => c.id))
  )
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sorted = [...collections].sort(byName)
  const none = collections.length === 0

  const toggle = (id: string): void =>
    setChecked((c) => {
      const next = new Set(c)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  /** The id for a typed name: an existing collection with that name, or a newly created one. */
  const collectionFor = async (name: string): Promise<string> => {
    const existing = collections.find((c) => c.name.toLowerCase() === name.toLowerCase())
    return existing ? existing.id : (await window.api.createCollection(name)).id
  }

  const create = async (): Promise<void> => {
    if (!newName.trim()) return
    setBusy(true)
    setError(null)
    try {
      const id = await collectionFor(newName.trim())
      setChecked((c) => new Set(c).add(id))
      setNewName('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      // A name typed but not yet created counts too, so OK never loses it.
      const ids = new Set(checked)
      if (newName.trim()) ids.add(await collectionFor(newName.trim()))
      await window.api.setGameCollections(game.id, [...ids])
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Dialog
      title="Add to collection"
      onClose={onClose}
      width={460}
      busy={busy}
      footer={
        <>
          <Button variant="primary" disabled={busy || (none && !newName.trim())} onClick={() => void save()}>
            OK
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="settings-section">
        {none ? (
          <div className="settings-row-text">
            You don't have any collections yet. Name your first one and <b>{game.name}</b> will be added to it.
          </div>
        ) : (
          <>
            <div className="settings-row-text">
              Choose the collections for <b>{game.name}</b>. It can be in as many as you like.
            </div>
            <div className="collection-pick-list sunken">
              {sorted.map((c) => (
                <label key={c.id} className="collection-pick-item">
                  <span className="checkbox">
                    <input type="checkbox" checked={checked.has(c.id)} onChange={() => toggle(c.id)} />
                  </span>
                  <span className="delete-name">{c.name}</span>
                  <span className="delete-launcher">
                    {c.gameIds.length} game{c.gameIds.length === 1 ? '' : 's'}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        <div className="new-collection-row">
          <input
            className={`field sunken ${error ? 'field-error' : ''}`}
            placeholder={none ? 'Collection name, e.g. Racing games' : 'New collection'}
            aria-label="New collection name"
            maxLength={60}
            value={newName}
            autoFocus={none}
            disabled={busy}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              void (none ? save() : create())
            }}
          />
          {!none && (
            <Button disabled={busy || !newName.trim()} onClick={() => void create()}>
              Create
            </Button>
          )}
        </div>
        {error && <div className="settings-error">{error}</div>}
      </div>
    </Dialog>
  )
}

interface NameProps {
  title: string
  initial?: string
  confirmLabel: string
  /** Rejects with a message to show, e.g. when the name is taken. */
  onSubmit: (name: string) => Promise<void>
  onClose: () => void
}

/** Ask for a collection name: used for New collection and Rename. */
export function CollectionNameDialog({ title, initial = '', confirmLabel, onSubmit, onClose }: NameProps): JSX.Element {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (): Promise<void> => {
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(name.trim())
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={title}
      onClose={onClose}
      width={400}
      busy={busy}
      footer={
        <>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void submit()}>
            {confirmLabel}
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="settings-section">
        <input
          className={`field sunken ${error ? 'field-error' : ''}`}
          aria-label="Collection name"
          maxLength={60}
          value={name}
          autoFocus
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void submit()}
        />
        {error && <div className="settings-error">{error}</div>}
      </div>
    </Dialog>
  )
}
