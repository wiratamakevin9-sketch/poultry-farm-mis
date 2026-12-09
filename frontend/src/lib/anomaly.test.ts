import { describe, expect, it } from 'vitest'
import specRaw from '../../../backend/ml/anomaly_vectors.json'
import { evaluateAnomaly, type AnomalyModel } from './anomaly'

interface VectorCase {
  name: string
  use_model: boolean
  record: {
    house_id: string
    hdp: number
    feed_per_bird_g: number
    dead: number
    live_birds: number
    temp_max_c?: number
  }
  history: { hdp: number; feed_per_bird_g: number; dead: number }[]
  expected: { triggered: boolean; severity: string; changes: string[] }
}

const SPEC = specRaw as {
  model: AnomalyModel
  cases: VectorCase[]
}

describe('evaluateAnomaly (shared Python/TypeScript test vectors)', () => {
  for (const c of SPEC.cases) {
    it(`matches expected result for ${c.name}`, () => {
      const res = evaluateAnomaly(c.record, c.history, c.use_model ? SPEC.model : null)
      expect(res.triggered).toBe(c.expected.triggered)
      expect(res.severity).toBe(c.expected.severity)
      expect(res.changes).toEqual(c.expected.changes)
    })
  }
})
