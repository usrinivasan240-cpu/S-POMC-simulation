import type { DefaultsResponse, EnvironmentCatalogue, LabResponse, SimConfig, SimResult } from '../types'

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (body?.detail) message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export function fetchDefaults(): Promise<DefaultsResponse> {
  return api<DefaultsResponse>('/defaults')
}

export function fetchEnvironments(): Promise<EnvironmentCatalogue> {
  return api<EnvironmentCatalogue>('/environments')
}

export function simulate(config: SimConfig): Promise<SimResult> {
  return api<SimResult>('/simulate', {
    method: 'POST',
    body: JSON.stringify({ config }),
  })
}

export function runLab(tool: string, params: Record<string, any>): Promise<LabResponse> {
  return api<LabResponse>(`/lab/${tool}`, {
    method: 'POST',
    body: JSON.stringify(params),
  })
}

export async function fetchReport(config: SimConfig): Promise<string> {
  const res = await fetch(`${API_BASE}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config }),
  })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.text()
}

export function fetchValidation(full = false): Promise<any> {
  return api<any>(`/validation?full=${full ? 'true' : 'false'}`)
}

export function runSensitivity(
  config: SimConfig,
  parameters?: string[],
  relativeStep = 0.1,
): Promise<any> {
  return api<any>('/sensitivity', {
    method: 'POST',
    body: JSON.stringify({ config, parameters, relative_step: relativeStep }),
  })
}

export function checkHealth(): Promise<{ status: string }> {
  return api<{ status: string }>('/health')
}
