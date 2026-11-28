import { validateAircraft } from './aircraftInput'
import { defaultFilter, minNearbyNm, type PairFilter } from './pairView'
import { initialScenario, samples, maxTotalAircraft, maxUserAircraft, type MarkerAircraft, type Thresholds } from './scenario'
import type { CatalogSelection } from './ScenariosPage'

export const workspaceKey = 'airseparator-workspace-v2'
export const legacyKey = 'airseparator-workspace-v1'
export const maxBackupBytes = 65536

export interface MapSettings {
  height: number
  hover: boolean
  legend: boolean
  position: { lat: number; lng: number; zoom: number } | null
}
export interface Workspace {
  version: 2
  name: string
  scenario: MarkerAircraft[]
  user: MarkerAircraft[]
  thresholds: Partial<Thresholds>
  catalog: CatalogSelection
  filter: PairFilter
  selected: string
  showRoster: boolean
  map: MapSettings
}
export function defaultWorkspace(wide: boolean): Workspace {
  return { version: 2, name: initialScenario.name, scenario: initialScenario.aircraft, user: [],
    thresholds: {}, catalog: { selected: initialScenario.name, region: '', type: '', warning: '' },
    filter: defaultFilter, selected: '', showRoster: true,
    map: { height: wide ? 450 : 300, hover: true, legend: wide, position: null } }
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message)
}
function object(value: unknown, required: string[], optional: string[] = []): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Expected a workspace object.')
  check(required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key)), 'Unexpected or missing workspace field.')
}
function number(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}
function choice(value: unknown, choices: string[]) {
  return typeof value === 'string' && choices.includes(value)
}
function parse(raw: string): unknown {
  check(raw.length <= maxBackupBytes && new Blob([raw]).size <= maxBackupBytes, 'Workspace exceeds 64 KiB.')
  return JSON.parse(raw)
}
export function decodeWorkspace(raw: string): Workspace {
  const w = parse(raw)
  object(w, Object.keys(defaultWorkspace(true)))
  check(w.version === 2, 'Unsupported workspace version.')
  const names = samples.map(s => s.name)
  check(typeof w.name === 'string' && names.includes(w.name), 'Unknown scenario.')
  check(Array.isArray(w.scenario) && Array.isArray(w.user) && w.user.length <= maxUserAircraft &&
    w.scenario.length + w.user.length <= maxTotalAircraft, 'Workspace exceeds aircraft limits or has an invalid roster.')
  const used = new Set<string>()
  function restore(p: unknown) {
    object(p, ['callSign','color','latitudeDegrees','longitudeDegrees','altitudeFeet'])
    check(typeof p.callSign === 'string' && typeof p.color === 'string' && typeof p.latitudeDegrees === 'number' &&
      typeof p.longitudeDegrees === 'number' && typeof p.altitudeFeet === 'number', 'Invalid aircraft field.')
    const plane = validateAircraft({callSign: p.callSign, color: p.color, latitudeDegrees: String(p.latitudeDegrees),
      longitudeDegrees: String(p.longitudeDegrees), altitudeFeet: String(p.altitudeFeet)}, used)
    used.add(plane.callSign)
    return plane
  }
  const scenario = w.scenario.map(restore), user = w.user.map(restore)
  object(w.thresholds, [], ['horizontalNm','verticalFeet'])
  check((w.thresholds.horizontalNm === undefined || number(w.thresholds.horizontalNm, 0.5, 20)) &&
    (w.thresholds.verticalFeet === undefined || number(w.thresholds.verticalFeet, 100, 5000)), 'Invalid thresholds.')
  object(w.catalog, ['region','type','warning','selected'])
  const c = w.catalog
  check(choice(c.selected, names) && choice(c.region, ['', ...samples.map(s => s.region)]) &&
    choice(c.type, ['', ...samples.map(s => s.type)]) && choice(c.warning, ['', 'Warning','No Warning']), 'Invalid scenario filters.')
  object(w.filter, ['scope','radius','status'])
  check((w.filter.scope === 'all' || w.filter.scope === 'nearby') && number(w.filter.radius, minNearbyNm, Number.MAX_VALUE) &&
    choice(w.filter.status, ['any','WARNING','NO_WARNING']), 'Invalid pair filter.')
  check(typeof w.selected === 'string' && (w.selected === '' || /^[A-Z0-9]{1,7}\/[A-Z0-9]{1,7}$/.test(w.selected)), 'Invalid selected pair.')
  object(w.map, ['hover','legend','height','position'])
  check(typeof w.showRoster === 'boolean' && typeof w.map.hover === 'boolean' && typeof w.map.legend === 'boolean' &&
    number(w.map.height, 260, 700), 'Invalid workspace preferences.')
  if (w.map.position !== null) {
    object(w.map.position, ['lat','lng','zoom'])
    const p = w.map.position
    check(number(p.lat, -90, 90) && number(p.lng, -180, 180) && number(p.zoom, 1, 19), 'Invalid map position.')
  }
  return { ...w, scenario, user } as unknown as Workspace
}
export function readWorkspace() {
  const initial = defaultWorkspace(window.innerWidth > 620)
  try {
    const raw = localStorage.getItem(workspaceKey)
    if (raw !== null) return { workspace: decodeWorkspace(raw), raw, migrate: false, error: '' }
    const legacy = sessionStorage.getItem(legacyKey)
    if (legacy !== null) {
      const old = parse(legacy)
      object(old, ['name','scenario','user','catalog'])
      return { workspace: decodeWorkspace(JSON.stringify({...initial, ...old})), raw, migrate: true, error: '' }
    }
    return { workspace: initial, raw, migrate: false, error: '' }
  } catch {
    return { workspace: initial, raw: null, migrate: false, error: 'Could not read the saved workspace. Import a backup or reset the workspace to enable local saving.' }
  }
}
