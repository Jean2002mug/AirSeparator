import { useLayoutEffect, useRef, useState } from 'react'
import { FileInput } from 'lucide-react'
import { decodeWorkspace, maxBackupBytes, type Workspace } from './workspace'

export function WorkspaceControls({workspace, status, onImport, onReset}: {
  workspace: Workspace
  status: string
  onImport: (workspace: Workspace) => void
  onReset: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)
  const resetButton = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState<'reset' | Workspace | null>(null)
  const resetting = pending === 'reset'
  useLayoutEffect(() => {
    if (pending) dialog.current?.showModal()
  }, [pending])
  function dismiss() {
    dialog.current?.close()
    setPending(null)
    const trigger = resetting ? resetButton : importButton
    trigger.current?.focus()
  }
  const [error, setError] = useState('')
  function download() {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {type: 'application/json'})
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'airseparator-workspace-v2.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function restore(file?: File) {
    if (!file) return
    try {
      if (file.size > maxBackupBytes) throw Error('Workspace exceeds 64 KiB.')
      const next = decodeWorkspace(await file.text())
      setError('')
      setPending(next)
    } catch (e) { setError('Import failed. ' + (e instanceof Error ? e.message : 'Could not read file.')) }
  }
  return <footer className="workspace-controls" aria-label="Local workspace">
    <small aria-live="polite">{status}</small>
    <button onClick={download}>Export Workspace</button>
    <button ref={importButton} onClick={() => input.current?.click()}>Import Workspace</button>
    <input hidden ref={input} type="file" accept=".json,application/json" aria-label="Workspace backup"
      onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void restore(file) }} />
    <button ref={resetButton} onClick={() => setPending('reset')}>Reset Workspace</button>
    {pending && <dialog ref={dialog} className={'workspace-dialog' + (resetting ? ' reset' : '')}
      aria-labelledby="workspace-title" aria-describedby="workspace-description" onCancel={event => {
        event.preventDefault()
        dismiss()
      }}>
      <div className="workspace-dialog-body">
        {!resetting && <span className="workspace-dialog-icon" aria-hidden="true"><FileInput /></span>}
        <h2 id="workspace-title">{resetting ? 'Reset your workspace?' : 'Import this workspace?'}</h2>
        <p id="workspace-description">{resetting
          ? 'This removes your local workspace, including your aircraft, scenario edits and settings. Export a backup first if you want to keep them.'
          : 'The aircraft and settings in this backup will replace your current workspace.'}</p>
        {!resetting && <div className="workspace-preview"><strong>{pending.name}</strong>
          <span>{pending.scenario.length} scenario aircraft · {pending.user.length} user-added</span></div>}
      </div>
      <div className="workspace-dialog-actions">
        <button autoFocus onClick={dismiss}>Cancel</button>
        <button className="primary" onClick={() => {
          dismiss()
          setError('')
          if (resetting) onReset()
          else onImport(pending)
        }}>{resetting ? 'Reset workspace' : 'Import workspace'}</button>
      </div>
    </dialog>}
    {error && <span role="alert">{error}</span>}
  </footer>
}
