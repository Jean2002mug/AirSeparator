import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import logo from './assets/airseparator.svg'
import { AircraftPage } from './AircraftPage'
import { SimulationPage } from './SimulationPage'
import { ScenariosPage, type CatalogSelection } from './ScenariosPage'
import { ResultsPage } from './ResultsPage'
import { AboutPage } from './AboutPage'
import { WelcomeDialog, Tutorial } from './Tutorial'
import { readProgress, saveProgress, type Progress } from './onboarding'
import {
  calculationBody,
  maxTotalAircraft,
  inRange,
  pairId,
  samples,
  type Scenario,
  type Config,
  type Results,
  type Thresholds,
} from './scenario'
import { useApi } from './useApi'
import { visiblePairs, type PairFilter, type Card } from './pairView'
import { defaultWorkspace, legacyKey, readWorkspace, workspaceKey, type Workspace } from './workspace'
import { WorkspaceControls } from './WorkspaceControls'

const pages = ['Simulation', 'Aircraft', 'Scenarios', 'Results', 'About'] as const
type Page = (typeof pages)[number]
function currentPage(): Page {
  if (window.location.hash === '#about/tutorial') return 'About'
  return pages.find((p) => '#' + p.toLowerCase() === window.location.hash) ?? 'Simulation'
}
function initialTheme() {
  try {
    const saved = localStorage.getItem('airseparator-theme')
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    /* Storage can be disabled. */
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
export default function App() {
  const [page, setPage] = useState(currentPage),
    [theme, setTheme] = useState(initialTheme)
  const [startup] = useState(readWorkspace)
  const [progress, setProgress] = useState(readProgress)
  const [welcome, setWelcome] = useState(!progress && startup.raw === null && !startup.migrate && !startup.error)
  const [tutorial, setTutorial] = useState(window.location.hash === '#about/tutorial')
  const [step, setStep] = useState<number | null>(null)
  useEffect(() => {
    if (welcome) saveProgress({status: 'seen', step: 0})
  }, [welcome])
  function record(status: Progress['status'], next: number) {
    const entry: Progress = {
      status: progress?.status === 'completed' ? 'completed' : status,
      step: Math.max(next, progress?.step ?? 0),
    }
    saveProgress(entry)
    setProgress(entry)
  }
  function advance(next: number) {
    record('started', next)
    setStep(next)
  }
  const [workspace, setWorkspace] = useState(startup.workspace)
  const [blocked, setBlocked] = useState(Boolean(startup.error))
  const [revision, setRevision] = useState(0)
  const lastSaved = useRef<Workspace | null>(startup.migrate ? null : startup.workspace)
  const previousRecord = useRef<string | null | undefined>(startup.raw)
  const [saveFailed, setSaveFailed] = useState(Boolean(startup.error))
  const [saved, setSaved] = useState(lastSaved.current)
  const { scenario, user, catalog, filter, showRoster, selected } = workspace
  const sample = samples.find(s => s.name === workspace.name)!
  const update = (changes: Partial<Workspace>) => setWorkspace(w => ({...w, ...changes}))
  const updateCatalog = (changes: Partial<CatalogSelection>) => update({ catalog: {...catalog, ...changes} })
  const aircraft = useMemo(() => [...scenario, ...user], [scenario, user])
  const [inputs, setInputs] = useState<Partial<Record<keyof Thresholds, string>>>({})
  const [error, setError] = useState(startup.error), [attempt, setAttempt] = useState(0)
  useLayoutEffect(() => {
    if (blocked || workspace === lastSaved.current) return
    try {
      // An explicit import may replace the record. An edit in a stale tab should preserve it.
      if (previousRecord.current !== undefined && localStorage.getItem(workspaceKey) !== previousRecord.current) {
        setBlocked(true)
        setError('Another tab changed this workspace. Export your edits or reload to open the latest saved copy.')
        return
      }
      const raw = JSON.stringify(workspace)
      localStorage.setItem(workspaceKey, raw)
      previousRecord.current = raw
      lastSaved.current = workspace
      setSaved(workspace)
      setSaveFailed(false)
    } catch { setSaveFailed(true) }
  }, [workspace, blocked])
  function replaceWorkspace(next: Workspace, reset: boolean) {
    if (reset) {
      try {
        sessionStorage.removeItem(legacyKey)
        localStorage.removeItem(workspaceKey)
      } catch {
        setError('Could not remove the local workspace.')
        return
      }
      lastSaved.current = next
      previousRecord.current = null
      setSaved(next)
    } else {
      lastSaved.current = null
      previousRecord.current = undefined
    }
    setBlocked(false)
    setSaveFailed(false)
    setError('')
    setInputs({})
    setRevision(n => n + 1)
    setAttempt(n => n + 1)
    setWorkspace(next)
  }
  const settings = useApi<Config>('/api/config', undefined, true, attempt)
  const config = settings?.data
  const values = {
    horizontalNm: inputs.horizontalNm ?? String(workspace.thresholds.horizontalNm ?? config?.defaults.horizontalNm ?? ''),
    verticalFeet: inputs.verticalFeet ?? String(workspace.thresholds.verticalFeet ?? config?.defaults.verticalFeet ?? ''),
  }
  const thresholds = { horizontalNm: Number(values.horizontalNm), verticalFeet: Number(values.verticalFeet) }
  const validThresholds =
    !!config &&
    inRange(values.horizontalNm, config.limits.horizontalNm) &&
    inRange(values.verticalFeet, config.limits.verticalFeet)
  const limit = config?.limits.aircraft.max ?? maxTotalAircraft
  const validCount = aircraft.length >= (config?.limits.aircraft.min ?? 2) && aircraft.length <= limit
  const calc = useApi<Results>(
    '/api/conflicts',
    calculationBody(aircraft, thresholds),
    validThresholds && validCount,
    attempt,
  )
  const results = calc?.data
  const pairs = useMemo(() => visiblePairs(results?.pairs ?? [], filter), [results, filter])
  function changeFilter(update: Partial<PairFilter>) {
    setWorkspace(w => ({ ...w, filter: {...w.filter, ...update}, showRoster: false }))
  }
  function chooseCard(card: Card) {
    update({showRoster: card === 'Aircraft', filter: {...filter,
      scope: card === 'Aircraft Pairs' ? 'nearby' : filter.scope,
      status: card === 'Warning Pairs' ? 'WARNING' : card === 'No-Warning Pairs' ? 'NO_WARNING' : 'any' }})
  }
  const view = { filter, change: changeFilter, pairs }
  const pair =
    pairs.find((p) => pairId(p) === selected) ?? pairs.find((p) => p.status === 'WARNING') ?? pairs[0]
  useEffect(() => {
    if (results && selected && !pairs.some(p => pairId(p) === selected)) setWorkspace(w => ({...w, selected: ''}))
  }, [results, pairs, selected])
  const apiError = settings?.error || calc?.error
  const message = apiError
    ? 'Engine results unavailable.'
    : !config
      ? 'Connecting to the engine…'
      : !validCount
        ? 'Use ' + (config?.limits.aircraft.min ?? 2) + '–' + limit + ' aircraft to calculate separation.'
        : !validThresholds
          ? 'Enter thresholds within the displayed ranges.'
          : 'Calculating separation…'
  useEffect(() => {
    const change = () => {
      setPage(currentPage())
      const showingTutorial = window.location.hash === '#about/tutorial'
      setTutorial(showingTutorial)
      if (!showingTutorial) setStep(null)
      setError('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    document.title = page + ' · AirSeparator'
  }, [page])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('airseparator-theme', theme)
    } catch {
      /* Session theme still works. */
    }
  }, [theme])
  function load(s: Scenario) {
    const duplicate = user.find((p) => s.aircraft.some((a) => a.callSign === p.callSign))
    if (duplicate || user.length + s.aircraft.length > limit) {
      setError(
        duplicate
          ? 'Rename or remove your aircraft ' + duplicate.callSign + ' before loading this scenario.'
          : 'Loading ' + s.name + ' would give ' + s.aircraft.length + ' scenario + ' + user.length + ' user-added aircraft. The limit is ' + limit + '. Remove ' + (user.length + s.aircraft.length - limit) + ' aircraft to load it.',
      )
      return
    }
    update({name: s.name, scenario: s.aircraft, selected: '', catalog: {...catalog, selected: s.name},
      thresholds: {}, map: {...workspace.map, position: null}})
    setInputs({})
    setError('')
    window.location.hash = 'simulation'
  }
  const choose = (p: NonNullable<typeof pair>) => update({selected: pairId(p)})
  return (
    <>
      <a
        className="skip"
        href="#page-content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('page-content')?.focus()
        }}
      >
        Skip to content
      </a>
      <header>
        <div className="header-inner">
          <a className="brand" href="#simulation">
            <img src={logo} alt="" />
            <span>
              <b>AirSeparator</b>
              <small>Aircraft Separation Simulator</small>
            </span>
          </a>
          <nav aria-label="Main navigation">
            {pages.map((p) => (
              <a key={p} aria-current={p === page ? 'page' : undefined} href={'#' + p.toLowerCase()}>
                {p}
              </a>
            ))}
          </nav>
          <button
            className="theme-switch"
            aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Sun />
            <Moon />
          </button>
        </div>
      </header>
      <div key={revision} id="page-content" tabIndex={-1}>
        {(error || apiError) && (
          <div role="alert" className="banner">
            {error || apiError}{' '}
            <button
              onClick={() => {
                setError('')
                if (apiError) setAttempt((n) => n + 1)
              }}
            >
              {apiError ? 'Retry' : 'Dismiss'}
            </button>
          </div>
        )}
        {page === 'Simulation' && (
          <SimulationPage
            mapSettings={workspace.map}
            changeMap={changes => setWorkspace(w => ({...w, map: {...w.map, ...changes}}))}
            aircraft={aircraft}
            scenario={sample}
            scenarioAircraft={scenario}
            view={view}
            showRoster={showRoster}
            onCard={chooseCard}
            load={load}
            results={results}
            pair={pair}
            select={choose}
            thresholds={thresholds}
            values={values}
            config={config}
            change={(key, v) => {
              setInputs({ ...inputs, [key]: v })
              if (config && inRange(v, config.limits[key])) update({thresholds: {...workspace.thresholds, [key]: Number(v)}})
            }}
            message={message}
          />
        )}
        {page === 'Aircraft' && (
          <AircraftPage
            user={user}
            scenario={scenario}
            limit={limit}
            add={(rows, mode) => setWorkspace(w => ({...w, user: mode === 'replace' ? rows : [...w.user, ...rows]}))}
            replace={(old, p) => {
              const key = user.includes(old) ? 'user' : 'scenario'
              update({[key]: workspace[key].map(a => a === old ? p : a)})
            }}
            remove={p => {
              const key = user.includes(p) ? 'user' : 'scenario'
              update({[key]: workspace[key].filter(a => a !== p)})
            }}
          />
        )}
        {page === 'Scenarios' && <ScenariosPage catalog={catalog} change={updateCatalog} onLoad={load} />}
        {page === 'Results' && (
          <ResultsPage
            view={view}
            onCard={chooseCard}
            aircraft={aircraft}
            title={sample.name + ' (' + aircraft.length + ')'}
            results={results}
            pair={pair}
            select={choose}
            thresholds={thresholds}
            message={message}
          />
        )}
        {page === 'About' && <AboutPage tutorial={tutorial} content={
          <Tutorial step={step} progress={progress} advance={advance} finish={status => {
            record(status, step ?? 0)
            setStep(null)
          }} results={results} thresholds={thresholds} />
        } />}
      </div>
      {(!tutorial || step === null) && <WorkspaceControls workspace={workspace} status={blocked || saveFailed ? 'Could not save' : saved === workspace ? 'Saved locally' : 'Saving'}
        onImport={next => replaceWorkspace(next, false)} onReset={() => replaceWorkspace(defaultWorkspace(window.innerWidth > 620), true)} />}
      {welcome && <WelcomeDialog start={() => {
        setWelcome(false)
        advance(0)
        window.location.hash = 'about/tutorial'
      }} skip={() => {
        record('skipped', 0)
        setWelcome(false)
        document.querySelector<HTMLElement>('nav [aria-current="page"]')?.focus()
      }} />}
    </>
  )
}
