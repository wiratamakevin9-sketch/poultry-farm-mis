/**
 * UC9 Offline Probable-Cause Ranker (TypeScript).
 *
 * IMPORTANT: Must match `backend/app/disease_ranker.py` identically.
 * Both are verified against `backend/ml/ranker_vectors.json`.
 * Output is NEVER a diagnosis and NEVER includes treatment or dosage text.
 */

import conditionsData from '../../../backend/ml/conditions.json'
import { SYMPTOMS } from './symptoms'

export const DISCLAIMER_ID = 'Ini bukan diagnosis. Hubungi dokter hewan.'
export const DRAFT_BANNER_ID = 'Draf: belum ditinjau dokter hewan'
export const URGENT_BANNER_ID = 'Hubungi dokter hewan sekarang'
export const HEADING_ID = 'Kemungkinan penyebab untuk dibahas dengan dokter hewan'

const PRODUCTION_LABELS: Record<string, string> = {
  HDP_DROP: 'Produksi telur (HDP) turun',
  FEED_DROP: 'Konsumsi pakan per ekor turun',
  MORTALITY_SPIKE: 'Kematian ayam melonjak',
}

interface ConditionWeights {
  production?: Record<string, number>
  symptoms?: Record<string, number>
  weather_heat_c_min?: number
  weather_heat_weight?: number
  biosecurity_gap_days_min?: number
  biosecurity_gap_weight?: number
  recent_vaccination_days_max?: number
  recent_vaccination_weight?: number
}

interface ConditionEntry {
  code: string
  name_id: string
  category: string
  summary_id: string
  weights: ConditionWeights
}

interface KnowledgeBase {
  source: string
  status: string
  reviewed_by: string
  reviewed_on: string
  conditions: ConditionEntry[]
}

export interface RankedCause {
  code: string
  name_id: string
  category: string
  summary_id: string
  relative_score: number
  matched_signs: string[]
}

export interface RankInput {
  changes?: string[]
  symptoms?: string[]
  dead?: number
  temp_max_c?: number | null
  days_since_disinfection?: number | null
  days_since_vaccination?: number | null
}

export interface RankResult {
  heading: string
  disclaimer: string
  draft_notice: string
  urgent_notice: string
  urgent_mortality: boolean
  kb_status: string
  reviewed_by: string
  causes: RankedCause[]
}

const DEFAULT_KB = conditionsData as unknown as KnowledgeBase

export function isDraftKnowledgeBase(kb: KnowledgeBase = DEFAULT_KB): boolean {
  return !String(kb.reviewed_by || '').trim()
}

export function rankProbableCauses(
  input: RankInput,
  kb: KnowledgeBase = DEFAULT_KB,
  topN = 5,
): RankResult {
  const changeSet = new Set(input.changes ?? [])
  const symptomSet = new Set(input.symptoms ?? [])
  const dead = Math.trunc(Number(input.dead ?? 0))
  const urgent =
    changeSet.has('MORTALITY_SPIKE') || symptomSet.has('SUDDEN_DEATH') || dead >= 10

  const scored: Array<{
    code: string
    name_id: string
    category: string
    summary_id: string
    raw_score: number
    matched_signs: string[]
  }> = []

  for (const cond of kb.conditions ?? []) {
    const weights = cond.weights ?? {}
    let score = 0
    const matched: string[] = []

    for (const [code, w] of Object.entries(weights.production ?? {})) {
      if (changeSet.has(code)) {
        score += Number(w)
        matched.push(PRODUCTION_LABELS[code] ?? code)
      }
    }

    for (const [code, w] of Object.entries(weights.symptoms ?? {})) {
      if (symptomSet.has(code)) {
        score += Number(w)
        matched.push(SYMPTOMS[code] ?? code)
      }
    }

    if (
      weights.weather_heat_c_min != null &&
      input.temp_max_c != null &&
      Number(input.temp_max_c) >= Number(weights.weather_heat_c_min)
    ) {
      score += Number(weights.weather_heat_weight ?? 0)
      matched.push(`Suhu panas (${Number(input.temp_max_c).toFixed(1)}°C)`)
    }

    if (
      weights.biosecurity_gap_days_min != null &&
      input.days_since_disinfection != null &&
      Math.trunc(Number(input.days_since_disinfection)) >= Number(weights.biosecurity_gap_days_min)
    ) {
      score += Number(weights.biosecurity_gap_weight ?? 0)
      matched.push(`Disinfeksi terakhir ${Math.trunc(Number(input.days_since_disinfection))} hari lalu`)
    }

    if (
      weights.recent_vaccination_days_max != null &&
      input.days_since_vaccination != null &&
      Math.trunc(Number(input.days_since_vaccination)) >= 0 &&
      Math.trunc(Number(input.days_since_vaccination)) <= Number(weights.recent_vaccination_days_max)
    ) {
      score += Number(weights.recent_vaccination_weight ?? 0)
      matched.push(`Baru divaksin ${Math.trunc(Number(input.days_since_vaccination))} hari lalu`)
    }

    if (score > 0) {
      scored.push({
        code: cond.code,
        name_id: cond.name_id,
        category: cond.category,
        summary_id: cond.summary_id,
        raw_score: Math.round(score * 100) / 100,
        matched_signs: matched,
      })
    }
  }

  scored.sort((a, b) => (b.raw_score !== a.raw_score ? b.raw_score - a.raw_score : a.code.localeCompare(b.code)))
  const top = scored.slice(0, topN)
  const total = top.reduce((s, x) => s + x.raw_score, 0) || 1
  const causes: RankedCause[] = top.map((item) => ({
    code: item.code,
    name_id: item.name_id,
    category: item.category,
    summary_id: item.summary_id,
    relative_score: Math.round((item.raw_score / total) * 1000) / 10,
    matched_signs: item.matched_signs,
  }))

  return {
    heading: HEADING_ID,
    disclaimer: DISCLAIMER_ID,
    draft_notice: isDraftKnowledgeBase(kb) ? DRAFT_BANNER_ID : '',
    urgent_notice: urgent ? URGENT_BANNER_ID : '',
    urgent_mortality: urgent,
    kb_status: String(kb.status || ''),
    reviewed_by: String(kb.reviewed_by || ''),
    causes,
  }
}
