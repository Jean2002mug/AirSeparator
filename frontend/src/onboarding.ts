export const tutorialKey = 'airseparator-tutorial-v1'
export const steps = [
  ['How far apart are two aircraft?', 'Imagine pausing a flight. AirSeparator shows where each aircraft is at that moment and measures the distance between them. The label beside each aircraft is its callsign, the name you use to find it on the map.'],
  ['Find an aircraft on the map', 'Each colored marker shows one aircraft. Select a marker to see its callsign, location and altitude (height in feet). With a keyboard, press Tab until the marker is highlighted, then press Enter to open its details.'],
  ['Add an aircraft', 'On the Aircraft page, give your aircraft a unique callsign. Latitude and longitude place it on the map. Altitude sets its height in feet. Try the filled-in practice form below. You can change the example callsign before choosing Add Aircraft.'],
  ['Try a different scenario', 'A scenario is a ready-made group of aircraft, each with a starting position and altitude. Choose a name to see what the example contains. Choose Load Scenario to use that group on your practice map.'],
  ['Understand a separation warning', 'The simulator checks two gaps between aircraft. The horizontal gap is their distance across the map. The vertical gap is the difference in their altitudes. A pair gets a warning only when both gaps are smaller than their limits.'],
  ['Read the results for two aircraft', 'Each row in Results compares two aircraft. Select a row by its callsigns to see their distances and warning status. In the app, Explain Pair asks AI to explain the result the simulator calculated.'],
  ['Save a copy of your work', 'Your workspace holds your aircraft, scenario and settings. The app saves changes in this browser. Choose Export Workspace to download a backup file. To use it later, choose Import Workspace and select the file. Review the preview before you replace your current aircraft and settings.'],
] as const

export interface Progress {
  status: 'seen' | 'started' | 'skipped' | 'completed'
  step: number
}
export function readProgress(): Progress | null {
  for (const name of ['sessionStorage', 'localStorage'] as const) {
    try {
      const record = JSON.parse(window[name].getItem(tutorialKey) ?? 'null')
      if (record && ['seen','started','skipped','completed'].includes(record.status) &&
        Number.isInteger(record.step) && record.step >= 0 && record.step < steps.length) return record
    } catch { /* Try the other storage when unavailable. */ }
  }
  return null
}
export function saveProgress(progress: Progress) {
  try {
    window.localStorage.setItem(tutorialKey, JSON.stringify(progress))
    window.sessionStorage.removeItem(tutorialKey)
  } catch {
    try { window.sessionStorage.setItem(tutorialKey, JSON.stringify(progress)) } catch { /* In-memory only. */ }
  }
}
