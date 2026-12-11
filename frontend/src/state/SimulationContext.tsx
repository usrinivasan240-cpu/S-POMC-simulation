import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { fetchDefaults, simulate as apiSimulate } from '../lib/api'
import type { DefaultsResponse, ScenarioId, SimConfig, SimResult } from '../types'

type Status = 'booting' | 'ready' | 'running' | 'error'

interface SimDataValue {
  defaults: DefaultsResponse | null
  config: SimConfig | null
  results: SimResult | null
  status: Status
  error: string | null
  scenarioId: ScenarioId
  setParam: (path: string, value: any) => void
  setSection: (section: string, patch: Record<string, any>) => void
  applyPatch: (patch: Record<string, any>) => void
  replaceConfig: (config: SimConfig) => void
  loadScenario: (id: string) => void
  resetBaseline: () => void
  rerun: () => void
}

interface PlaybackValue {
  time: number
  playing: boolean
  speed: number
  duration: number
  setPlaying: (v: boolean) => void
  setSpeed: (v: number) => void
  restart: () => void
  seekFraction: (f: number) => void
  seekTime: (t: number) => void
  step: (delta?: number) => void
}

const SimDataContext = createContext<SimDataValue | null>(null)
const PlaybackContext = createContext<PlaybackValue | null>(null)

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

function mergePatch<T>(root: T, patch: Record<string, any>): T {
  const next: any = deepClone(root)
  for (const [key, value] of Object.entries(patch)) {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      next[key] !== null &&
      typeof next[key] === 'object' &&
      !Array.isArray(next[key])
    ) {
      next[key] = mergePatch(next[key], value)
    } else {
      next[key] = deepClone(value)
    }
  }
  return next
}

function setPath(root: any, path: string, value: any): any {
  const next = deepClone(root)
  const parts = path.split('.')
  let node = next
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (node[parts[i]] === undefined || node[parts[i]] === null) node[parts[i]] = {}
    node = node[parts[i]]
  }
  node[parts[parts.length - 1]] = value
  return next
}

export function SimProvider({ children }: { children: ReactNode }) {
  const [defaults, setDefaults] = useState<DefaultsResponse | null>(null)
  const [config, setConfig] = useState<SimConfig | null>(null)
  const [results, setResults] = useState<SimResult | null>(null)
  const [status, setStatus] = useState<Status>('booting')
  const [error, setError] = useState<string | null>(null)
  const [scenarioId, setScenarioId] = useState<ScenarioId>('exploratory')

  const [time, setTime] = useState(0)
  const [playing, setPlayingState] = useState(true)
  const [speed, setSpeedState] = useState(120)

  const requestRef = useRef(0)
  const bootedRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetchDefaults()
      .then((data) => {
        if (cancelled) return
        setDefaults(data)
        setConfig(data.scenarios.exploratory ?? data.defaults)
        setScenarioId('exploratory')
        bootedRef.current = true
      })
      .catch((err: Error) => {
        if (cancelled) return
        setStatus('error')
        setError(`Cannot reach the simulation API at /api. Start the FastAPI server, then reload. (${err.message})`)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!config || !bootedRef.current) return
    const handle = window.setTimeout(() => {
      const req = ++requestRef.current
      setStatus('running')
      setError(null)
      apiSimulate(config)
        .then((data) => {
          if (req !== requestRef.current) return
          setResults(data)
          setStatus('ready')
          setTime(0)
          setPlayingState(true)
        })
        .catch((err: Error) => {
          if (req !== requestRef.current) return
          setStatus('error')
          setError(err.message)
        })
    }, 420)
    return () => window.clearTimeout(handle)
  }, [config])

  const duration = results?.meta.duration_s ?? 0

  useEffect(() => {
    if (!playing || duration <= 0) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const dtReal = Math.min(0.5, (now - last) / 1000)
      last = now
      setTime((prev) => {
        const next = prev + dtReal * speed
        return next >= duration ? next % duration : next
      })
    }, 50)
    return () => window.clearInterval(timer)
  }, [playing, speed, duration])

  const setParam = useCallback((path: string, value: any) => {
    setConfig((prev) => (prev ? setPath(prev, path, value) : prev))
    setScenarioId('custom')
  }, [])

  const setSection = useCallback((section: string, patch: Record<string, any>) => {
    setConfig((prev) => (prev ? { ...deepClone(prev), [section]: { ...prev[section], ...patch } } : prev))
    setScenarioId('custom')
  }, [])

  const applyPatch = useCallback((patch: Record<string, any>) => {
    setConfig((prev) => (prev ? mergePatch(prev, patch) : prev))
    setScenarioId('custom')
  }, [])

  const replaceConfig = useCallback((next: SimConfig) => {
    setConfig(deepClone(next))
    setScenarioId('custom')
  }, [])

  const loadScenario = useCallback(
    (id: string) => {
      if (!defaults) return
      const next = defaults.scenarios[id]
      if (!next) return
      setConfig(deepClone(next))
      setScenarioId(id as ScenarioId)
    },
    [defaults],
  )

  const resetBaseline = useCallback(() => {
    if (!defaults) return
    setConfig(deepClone(defaults.defaults))
    setScenarioId('custom')
  }, [defaults])

  const rerun = useCallback(() => {
    setConfig((prev) => (prev ? deepClone(prev) : prev))
  }, [])

  const setPlaying = useCallback((v: boolean) => setPlayingState(v), [])
  const setSpeed = useCallback((v: number) => setSpeedState(v), [])
  const restart = useCallback(() => {
    setTime(0)
    setPlayingState(true)
  }, [])
  const seekFraction = useCallback(
    (f: number) => {
      if (!duration) return
      setTime(Math.min(duration, Math.max(0, f * duration)))
    },
    [duration],
  )
  const seekTime = useCallback(
    (t: number) => {
      if (!duration) return
      setTime(Math.min(duration, Math.max(0, t)))
    },
    [duration],
  )
  const step = useCallback(
    (delta?: number) => {
      setPlayingState(false)
      const dt = delta ?? results?.meta.dt_s ?? 1
      setTime((prev) => {
        const next = prev + dt
        return duration > 0 ? Math.min(duration, next) : next
      })
    },
    [duration, results],
  )

  const simValue = useMemo<SimDataValue>(
    () => ({
      defaults,
      config,
      results,
      status,
      error,
      scenarioId,
      setParam,
      setSection,
      applyPatch,
      replaceConfig,
      loadScenario,
      resetBaseline,
      rerun,
    }),
    [defaults, config, results, status, error, scenarioId, setParam, setSection, applyPatch, replaceConfig, loadScenario, resetBaseline, rerun],
  )

  const playbackValue = useMemo<PlaybackValue>(
    () => ({ time, playing, speed, duration, setPlaying, setSpeed, restart, seekFraction, seekTime, step }),
    [time, playing, speed, duration, setPlaying, setSpeed, restart, seekFraction, seekTime, step],
  )

  return (
    <SimDataContext.Provider value={simValue}>
      <PlaybackContext.Provider value={playbackValue}>{children}</PlaybackContext.Provider>
    </SimDataContext.Provider>
  )
}

export function useSim(): SimDataValue {
  const ctx = useContext(SimDataContext)
  if (!ctx) throw new Error('useSim must be used inside SimProvider')
  return ctx
}

export function usePlayback(): PlaybackValue {
  const ctx = useContext(PlaybackContext)
  if (!ctx) throw new Error('usePlayback must be used inside SimProvider')
  return ctx
}

export interface Frame {
  index: number
  t: number
  [key: string]: any
}

export function useFrame(): Frame | null {
  const { results } = useSim()
  const { time } = usePlayback()
  return useMemo(() => {
    if (!results) return null
    const ts = results.timeseries
    const n = ts.t.length
    if (!n) return null
    const dt = results.meta.dt_s || 1
    const idx = Math.min(n - 1, Math.max(0, Math.round(time / dt)))
    const frame: Frame = { index: idx, t: ts.t[idx] }
    for (const key of Object.keys(ts)) {
      frame[key] = ts[key][idx]
    }
    return frame
  }, [results, time])
}
