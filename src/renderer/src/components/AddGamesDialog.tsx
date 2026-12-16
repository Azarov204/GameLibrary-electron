import { useState } from 'react'
import type { GameCandidate, NewGameInput, PlatformId } from '@shared/types'
import { PLATFORMS } from '@shared/types'
import { errorMessage } from '../lib/format'
import { Button, Dialog, ProgressBar } from './win95'

interface Row extends GameCandidate {
  include: boolean
  name: string
  chosenPlatform: PlatformId
}

type Phase = 'choose' | 'scanning' | 'review'

function toRow(c: GameCandidate, include: boolean): Row {
  return { ...c, include: include && !c.alreadyInLibrary, name: c.suggestedName, chosenPlatform: c.platform }
}

export function AddGamesDialog({
  onAdd,
  onClose
}: {
  onAdd: (inputs: NewGameInput[]) => Promise<void>
  onClose: () => void
}): JSX.Element {
  const [phase, setPhase] = useState<Phase>('choose')
  const [rows, setRows] = useState<Row[]>([])
  const [showOthers, setShowOthers] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const merge = (incoming: Row[]): void =>
    setRows((prev) => {
      const seen = new Set(prev.map((r) => r.executablePath))
      return [...prev, ...incoming.filter((r) => !seen.has(r.executablePath))]
    })

  const addExecutable = async (): Promise<void> => {
    setError(null)
    const path = await window.api.pickExecutable()
    if (!path) return
    try {
      const candidate = await window.api.inspectExecutable(path)
      merge([{ ...toRow(candidate, true), recommended: true }])
      setStatus(candidate.alreadyInLibrary ? 'That game is already in your library.' : null)
      setPhase('review')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const scanFolder = async (): Promise<void> => {
    setError(null)
    const path = await window.api.pickFolder('Choose a folder to scan for games', true)
    if (!path) return
    const previousPhase = phase
    setPhase('scanning')
    setStatus(path)
    try {
      const result = await window.api.scanFolder(path)
      merge(result.candidates.map((c) => toRow(c, c.recommended)))
      const found = result.candidates.filter((c) => c.recommended).length
      const notes = [`Found ${found} likely game${found === 1 ? '' : 's'} in ${result.filesScanned.toLocaleString()} files.`]
      if (result.truncated) notes.push('The folder was very large, so the scan stopped early.')
      setStatus(notes.join(' '))
      setPhase('review')
    } catch (err) {
      setError(errorMessage(err))
      setPhase(previousPhase === 'scanning' ? 'choose' : previousPhase)
    }
  }

  const update = (path: string, patch: Partial<Row>): void =>
    setRows((prev) => prev.map((r) => (r.executablePath === path ? { ...r, ...patch } : r)))

  const recommended = rows.filter((r) => r.recommended)
  const others = rows.filter((r) => !r.recommended)
  const visible = showOthers ? [...recommended, ...others] : recommended
  const selected = rows.filter((r) => r.include && !r.alreadyInLibrary)
  const invalid = selected.some((r) => !r.name.trim())

  const submit = async (): Promise<void> => {
    if (selected.length === 0 || invalid) return
    setAdding(true)
    setError(null)
    try {
      await onAdd(selected.map((r) => ({ name: r.name.trim(), platform: r.chosenPlatform, executablePath: r.executablePath })))
    } catch (err) {
      setError(errorMessage(err))
      setAdding(false)
    }
  }

  return (
    <Dialog
      title="Add Games"
      onClose={onClose}
      busy={adding}
      width={phase === 'review' ? 900 : 480}
      footer={
        phase === 'review' ? (
          <>
            <span className="footer-left">
              <Button onClick={addExecutable} disabled={adding}>
                + Executable...
              </Button>
              <Button onClick={scanFolder} disabled={adding}>
                + Folder...
              </Button>
            </span>
            <Button variant="primary" disabled={selected.length === 0 || invalid || adding} onClick={submit}>
              {adding ? 'Adding...' : `Add ${selected.length} game${selected.length === 1 ? '' : 's'}`}
            </Button>
            <Button onClick={onClose} disabled={adding}>
              Cancel
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Cancel</Button>
        )
      }
    >
      {/* A disabled fieldset disables every control inside it while games are being added. */}
      <fieldset className="bare-fieldset" disabled={adding}>
      {error && <div className="error-banner">{error}</div>}

      {phase === 'choose' && (
        <div className="add-choose">
          <p>How would you like to add games?</p>
          <button type="button" className="big-choice raised" onClick={addExecutable}>
            <span className="big-choice-title">Single game</span>
            <span className="big-choice-text">Pick the game's executable file.</span>
          </button>
          <button type="button" className="big-choice raised" onClick={scanFolder}>
            <span className="big-choice-title">Scan a folder</span>
            <span className="big-choice-text">Pick a game folder or a whole library (e.g. steamapps\common) and I'll find the games.</span>
          </button>
        </div>
      )}

      {phase === 'scanning' && (
        <div className="scanning">
          <p>Searching for games in:</p>
          <code className="path sunken">{status}</code>
          <ProgressBar indeterminate />
        </div>
      )}

      {phase === 'review' && (
        <div className="review">
          {status && <p className="hint">{status}</p>}
          {visible.length === 0 ? (
            <div className="review-empty sunken">
              No games found. {others.length > 0 ? 'Try showing the other executables below.' : 'Try a different folder.'}
            </div>
          ) : (
            <div className="review-table-wrap sunken">
              <table className="table review-table">
                <thead>
                  <tr>
                    <th className="col-check" />
                    <th>Name</th>
                    <th className="col-platform">Launcher</th>
                    <th className="col-match">Match</th>
                    <th>Executable</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.executablePath} className={r.alreadyInLibrary ? 'row-muted' : ''}>
                      <td className="col-check">
                        <label className="checkbox">
                          <input
                            type="checkbox"
                            checked={r.include}
                            disabled={r.alreadyInLibrary}
                            onChange={(e) => update(r.executablePath, { include: e.target.checked })}
                            aria-label={`Include ${r.name}`}
                          />
                        </label>
                      </td>
                      <td>
                        <input
                          className={`field sunken ${r.include && !r.name.trim() ? 'field-error' : ''}`}
                          value={r.name}
                          disabled={r.alreadyInLibrary}
                          onChange={(e) => update(r.executablePath, { name: e.target.value })}
                        />
                      </td>
                      <td className="col-platform">
                        <select
                          className="field sunken"
                          value={r.chosenPlatform}
                          disabled={r.alreadyInLibrary}
                          onChange={(e) => update(r.executablePath, { chosenPlatform: e.target.value as PlatformId })}
                        >
                          {PLATFORMS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="col-match" title={r.reasons.join('\n') || 'No strong signals either way'}>
                        {r.alreadyInLibrary ? 'In library' : <ProgressBar value={r.confidence} />}
                      </td>
                      <td className="col-path" title={r.executablePath}>
                        {r.executablePath}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {others.length > 0 && (
            <label className="checkbox show-others">
              <input type="checkbox" checked={showOthers} onChange={(e) => setShowOthers(e.target.checked)} />
              <span>
                Show {others.length} other executable{others.length === 1 ? '' : 's'} that probably aren't games
              </span>
            </label>
          )}
        </div>
      )}
      </fieldset>
    </Dialog>
  )
}
