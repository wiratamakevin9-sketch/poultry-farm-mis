import { describe, expect, it } from 'vitest'
import vectorsRaw from '../../../backend/ml/ranker_vectors.json'
import {
  DISCLAIMER_ID,
  DRAFT_BANNER_ID,
  URGENT_BANNER_ID,
  rankProbableCauses,
  type RankInput,
} from './diseaseRanker'

interface VectorCase {
  name: string
  input: RankInput
  expected_top1: string
  expected_urgent: boolean
}

const SPEC = vectorsRaw as { cases: VectorCase[] }

describe('rankProbableCauses (shared Python/TypeScript test vectors)', () => {
  for (const c of SPEC.cases) {
    it(`matches expected ranking and safety banners for ${c.name}`, () => {
      const res = rankProbableCauses(c.input)
      expect(res.disclaimer).toBe(DISCLAIMER_ID)
      expect(res.draft_notice).toBe(DRAFT_BANNER_ID)
      expect(res.urgent_mortality).toBe(c.expected_urgent)
      if (c.expected_urgent) {
        expect(res.urgent_notice).toBe(URGENT_BANNER_ID)
      }
      expect(res.causes.length).toBeGreaterThanOrEqual(1)
      expect(res.causes[0].code).toBe(c.expected_top1)
    })
  }
})
