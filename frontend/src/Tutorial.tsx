import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, BookOpen, Plane } from 'lucide-react'
import { AirspaceMap } from './AirspaceMap'
import { PairTable, Interpretation } from './PairResults'
import { WorkspaceControls } from './WorkspaceControls'
import { defaultWorkspace } from './workspace'
import { AircraftForm } from './AircraftForm'
import { maxTotalAircraft, palette, samples, type Pair, type Results, type Thresholds } from './scenario'
import { steps, type Progress } from './onboarding'
import logo from './assets/airseparator.svg'

export function WelcomeDialog({start, skip}: {start: () => void; skip: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} className="workspace-dialog welcome-dialog" aria-labelledby="welcome-title"
    aria-describedby="welcome-description" onCancel={e => { e.preventDefault(); skip() }}>
    <div className="workspace-dialog-body">
      <img src={logo} alt="" width="54" height="54" />
      <h2 id="welcome-title">Welcome to AirSeparator</h2>
      <p id="welcome-description">Explore a simulated sky and learn what triggers a separation warning.
        Take a seven-step tour at your own pace, or head straight to the map.</p>
    </div>
    <div className="workspace-dialog-actions">
      <button className="primary" autoFocus onClick={start}>Start Guided Tutorial</button>
      <button onClick={skip}>Explore on My Own</button>
    </div>
  </dialog>
}

const exampleAircraft = {callSign: 'LAB52', latitudeDegrees: 45.1, longitudeDegrees: -73, altitudeFeet: 9500, color: palette[0]}
const freshPractice = () => defaultWorkspace(false)
const pointers = ['Read this aircraft’s callsign', 'Select an aircraft marker', 'Try the Add Aircraft form', 'Choose a group of aircraft',
  'Check both distances', 'Choose two aircraft by their callsigns', 'Try a backup with your practice aircraft']

interface Props {
  step: number | null
  progress: Progress | null
  advance: (step: number) => void
  finish: (status: 'skipped' | 'completed') => void
  results?: Results
  thresholds: Thresholds
}
export function Tutorial({step, progress, advance, finish, results, thresholds}: Props) {
  const [paused, setPaused] = useState(false)
  const [practice, setPractice] = useState(freshPractice)
  const [preview, setPreview] = useState(samples[0])
  const [selection, setSelection] = useState<Pair>()
  const pair = results?.pairs.find(p => p === selection) ?? results?.pairs[0]
  const [feedback, setFeedback] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [step])
  function replay() {
    setPractice(freshPractice())
    setPreview(samples[0])
    setFeedback('')
    setSelection(undefined)
    setPaused(false)
    advance(0)
  }
  function end(status: 'skipped' | 'completed') {
    setPaused(false)
    finish(status)
  }
  const roster = useMemo(() => [...practice.scenario, ...practice.user], [practice.scenario, practice.user])
  return <article className="tutorial">
    <h1 tabIndex={-1} ref={step === null ? heading : undefined}>Tutorial</h1>
    {step === null ? <section className="panel tour-intro">
      <BookOpen aria-hidden="true" />
      <h2>{progress?.status === 'completed' ? 'Tutorial complete' : 'Get to know AirSeparator'}</h2>
      <p>Explore seven features at your own pace. Practice edits stay inside the tour.</p>
      <div className="tour-actions">
        {progress?.status === 'started' && <button className="primary" onClick={() => advance(progress.step)}>Resume tutorial</button>}
        <button onClick={replay}>{progress?.status === 'completed' || progress?.status === 'started' ? 'Replay tutorial' : 'Start Guided Tutorial'}</button>
      </div>
    </section> : <section className="panel tour-card">
      <small>Step {step + 1} of {steps.length}{paused && ' · Paused'}</small>
      <progress value={step + 1} max={steps.length} aria-label="Tutorial progress" />
      <h2 ref={heading} tabIndex={-1}>{steps[step][0]}</h2>
      <p>{steps[step][1]}</p>
      <div className="tour-actions" aria-label="Tutorial controls">
        <button disabled={paused || step === 0} onClick={() => advance(step - 1)}>Back</button>
        <button className="primary" disabled={paused} onClick={() => step === steps.length - 1 ? end('completed') : advance(step + 1)}>
          {step === steps.length - 1 ? 'Finish' : 'Next'}</button>
        <button onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
        <button onClick={replay}>Replay</button><button onClick={() => end('skipped')}>Skip</button>
      </div>
      <div key={step} className="tour-demo" inert={paused} data-paused={paused}>
        <strong className="tour-pointer"><ArrowDown size={17} />{pointers[step]}</strong>
        {step === 0 && <div className="tour-aircraft"><Plane aria-hidden="true" /><strong>{practice.scenario[0]?.callSign ?? samples[0].aircraft[0].callSign}</strong>
          <span>Simulated aircraft · educational use</span></div>}
        {step === 1 && <AirspaceMap aircraft={roster} scenarioAircraft={practice.scenario}
          scenarioName={practice.name} settings={practice.map} change={map => setPractice(w => ({...w, map: {...w.map, ...map}}))} />}
        {step === 2 && <><AircraftForm mode="Add" example={practice.user.length ? undefined : exampleAircraft}
          roster={roster} limit={maxTotalAircraft} userCount={practice.user.length}
          onSave={aircraft => setPractice(w => ({...w, user: [...w.user, aircraft]}))} />
          <p role="status">{practice.user.length > 0 && 'On your practice map: ' + practice.user.map(p => p.callSign).join(', ')}</p></>}
        {step === 3 && <><label>Selected Scenario<select value={preview.name} onChange={e => setPreview(samples.find(s => s.name === e.target.value)!)}>{samples.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
          <p>{preview.description} · {preview.aircraft.length} aircraft</p>
          <button disabled={practice.user.some(p => preview.aircraft.some(a => a.callSign === p.callSign))}
            onClick={() => setPractice(w => ({...w, name: preview.name, scenario: preview.aircraft,
              catalog: {...w.catalog, selected: preview.name}, thresholds: {}, map: {...w.map, position: null}}))}>Load Scenario</button>
          <p role="status">Practice scenario · {practice.name}</p></>}
        {step === 4 && <details className="fold" open><summary>Separation thresholds</summary>
          <dl><dt>Distance across the map</dt><dd>Default limit: 5 nautical miles (NM)</dd><dt>Difference in altitude</dt><dd>Default limit: 1,000 feet (ft)</dd></dl>
          <p>For example, two aircraft 3 NM apart and 500 ft apart in altitude trigger a warning. At exactly 1,000 ft apart in altitude, the same pair gets No Warning.</p></details>}
        {step === 5 && (pair && results ? <><p>Pairs from your current simulation</p>
          <PairTable pairs={results.pairs} selected={pair} onSelect={setSelection} />
          <Interpretation preview pair={pair} thresholds={thresholds} aircraft={[]} /></>
          : <p>Open Results with two or more aircraft and valid thresholds to see the engine’s pair table.</p>)}
        {step === 6 && <WorkspaceControls workspace={practice} status="Practice workspace" onImport={w => {setPractice(w); setFeedback('Practice backup imported.')}}
          onReset={() => {setPractice(freshPractice()); setFeedback('Practice workspace reset.')}} />}
        {step === 6 && <p role="status">{feedback}</p>}
      </div>
    </section>}
    <details className="panel tour-guide"><summary>Written step-by-step guide</summary>
      <ol>{steps.map(([title, caption]) => <li key={title}><strong>{title}</strong><p>{caption}</p></li>)}</ol>
    </details>
  </article>
}
