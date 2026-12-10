const TO_2D: Record<string, string> = {
  battery: 'power',
  cathode: 'source',
  gun: 'source',
  transport: 'dla',
  shielding: 'radiation',
  collection: 'positron',
  moderator: 'positron',
}

const TO_3D: Record<string, string> = {
  source: 'cathode',
  positron: 'collection',
  radiation: 'shielding',
}

export function to2D(id: string): string {
  return TO_2D[id] ?? id
}

export function to3D(id: string): string {
  return TO_3D[id] ?? id
}
