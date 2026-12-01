// Kleine Helfer für JSON-Schemas im „strict"-Format (alle Felder Pflicht, keine Zusatzfelder).

export type Schema = Record<string, unknown>

export const str = (description?: string): Schema => ({ type: 'string', ...(description ? { description } : {}) })
export const int = (description?: string): Schema => ({ type: 'integer', ...(description ? { description } : {}) })
/** Kommazahl (01.12.2026: Lösungseinträge in Diagrammen, z. B. 41,75 oder 2,5) */
export const num = (description?: string): Schema => ({ type: 'number', ...(description ? { description } : {}) })
export const bool = (description?: string): Schema => ({ type: 'boolean', ...(description ? { description } : {}) })
export const arr = (items: Schema, description?: string): Schema => ({
  type: 'array',
  items,
  ...(description ? { description } : {})
})
export const obj = (properties: Record<string, Schema>): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false
})
export const enumOf = (values: string[]): Schema => ({ type: 'string', enum: values })
