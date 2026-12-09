/**
 * UC8 Offline Production Anomaly Evaluator (TypeScript).
 *
 * IMPORTANT: Must match `backend/app/anomaly.py` identically.
 * Both implementations are verified against `backend/ml/anomaly_vectors.json`.
 */

export const FALLBACK_MODEL_VERSION = 'fallback-rules-v1'

export interface AnomalyThresholds {
  hdp_warn_drop: number
  hdp_crit_drop: number
  feed_warn_drop_pct: number
  feed_crit_drop_pct: number
  dead_min_count: number
  dead_warn_mult: number
  dead_crit_mult: number
  dead_crit_count: number
  z_warn: number
  z_crit: number
  heat_temp_c: number
  heat_feed_g_per_c: number
}

export const DEFAULT_THRESHOLDS: AnomalyThresholds = {
  hdp_warn_drop: 4.0,
  hdp_crit_drop: 7.0,
  feed_warn_drop_pct: 7.0,
  feed_crit_drop_pct: 15.0,
  dead_min_count: 5,
  dead_warn_mult: 2.5,
  dead_crit_mult: 4.0,
  dead_crit_count: 10,
  z_warn: 3.0,
  z_crit: 4.5,
  heat_temp_c: 33.0,
  heat_feed_g_per_c: 1.5,
}

export interface FlockModelStats {
  days: number
  hdp_median: number
  hdp_mad: number
  feed_median: number
  feed_mad: number
  deaths_avg: number
}

export interface AnomalyModel {
  version: string
  trained_at: string
  method: string
  thresholds?: Partial<AnomalyThresholds>
  flocks?: Record<string, FlockModelStats>
}

export interface AnomalyInputRecord {
  house_id: string
  hdp: number
  feed_per_bird_g: number
  dead: number
  live_birds: number
  temp_max_c?: number | null
}

export interface AnomalyHistoryPoint {
  hdp: number
  feed_per_bird_g: number
  dead: number
}

export type AnomalySeverity = 'NONE' | 'WARNING' | 'CRITICAL'

export interface AnomalyResult {
  triggered: boolean
  severity: AnomalySeverity
  score: number
  changes: string[]
  metrics: {
    hdp: number | null
    expected_hdp: number | null
    hdp_drop: number | null
    feed_per_bird_g: number | null
    expected_feed_g: number | null
    feed_drop_pct: number | null
    dead: number
    deaths_7d_avg: number | null
    temp_max_c: number | null
  }
  model_version: string
}

function round2(v: number | null): number | null {
  if (v === null || Number.isNaN(v)) return null
  return Math.round(v * 100) / 100
}

export function evaluateAnomaly(
  record: AnomalyInputRecord,
  recentHistory: AnomalyHistoryPoint[] = [],
  model: AnomalyModel | null = null,
): AnomalyResult {
  const thresholds: AnomalyThresholds = {
    ...DEFAULT_THRESHOLDS,
    ...(model?.thresholds ?? {}),
  }
  const flockStats = model?.flocks?.[record.house_id]
  const useModelStats = Boolean(flockStats && flockStats.days >= 7)
  const modelVersion = model?.version || FALLBACK_MODEL_VERSION

  const hdp = Number(record.hdp || 0)
  const feedG = Number(record.feed_per_bird_g || 0)
  const dead = Math.trunc(Number(record.dead || 0))
  const tempVal =
    record.temp_max_c === undefined || record.temp_max_c === null
      ? null
      : Number(record.temp_max_c)

  let expectedHdp: number | null = null
  let expectedFeedG: number | null = null
  let deaths7dAvg = 0

  if (recentHistory.length >= 3) {
    expectedHdp = recentHistory.reduce((s, r) => s + Number(r.hdp), 0) / recentHistory.length
    expectedFeedG =
      recentHistory.reduce((s, r) => s + Number(r.feed_per_bird_g), 0) / recentHistory.length
    deaths7dAvg = recentHistory.reduce((s, r) => s + Number(r.dead), 0) / recentHistory.length
  } else if (useModelStats && flockStats) {
    expectedHdp = Number(flockStats.hdp_median)
    expectedFeedG = Number(flockStats.feed_median)
    deaths7dAvg = Number(flockStats.deaths_avg || 0)
  } else if (recentHistory.length > 0) {
    deaths7dAvg = recentHistory.reduce((s, r) => s + Number(r.dead), 0) / recentHistory.length
  }

  let adjustedExpectedFeedG = expectedFeedG
  if (
    adjustedExpectedFeedG !== null &&
    tempVal !== null &&
    tempVal > thresholds.heat_temp_c
  ) {
    const heatDrop = (tempVal - thresholds.heat_temp_c) * thresholds.heat_feed_g_per_c
    adjustedExpectedFeedG = Math.max(40.0, adjustedExpectedFeedG - heatDrop)
  }

  const changes: string[] = []
  let severityRank = 0 // 0 NONE, 1 WARNING, 2 CRITICAL
  const scoreParts: number[] = []

  const hdpDrop = expectedHdp !== null ? expectedHdp - hdp : 0
  const feedDropPct =
    adjustedExpectedFeedG && adjustedExpectedFeedG > 0
      ? ((adjustedExpectedFeedG - feedG) / adjustedExpectedFeedG) * 100
      : 0

  // 1. HDP drop
  let hdpZ = 0
  if (useModelStats && flockStats && expectedHdp !== null) {
    const hdpMad = Math.max(Number(flockStats.hdp_mad || 0), 1.0)
    hdpZ = (expectedHdp - hdp) / (1.4826 * hdpMad)
  }
  if (
    hdpDrop >= thresholds.hdp_crit_drop ||
    (useModelStats && hdpDrop >= thresholds.hdp_warn_drop && hdpZ >= thresholds.z_crit)
  ) {
    changes.push('HDP_DROP')
    severityRank = Math.max(severityRank, 2)
    scoreParts.push(Math.max(hdpDrop / thresholds.hdp_warn_drop, hdpZ))
  } else if (
    hdpDrop >= thresholds.hdp_warn_drop ||
    (useModelStats && hdpDrop >= 3.0 && hdpZ >= thresholds.z_warn)
  ) {
    changes.push('HDP_DROP')
    severityRank = Math.max(severityRank, 1)
    scoreParts.push(Math.max(hdpDrop / thresholds.hdp_warn_drop, hdpZ))
  }

  // 2. Feed per bird drop
  let feedZ = 0
  if (useModelStats && flockStats && adjustedExpectedFeedG !== null) {
    const feedMad = Math.max(Number(flockStats.feed_mad || 0), 2.0)
    feedZ = (adjustedExpectedFeedG - feedG) / (1.4826 * feedMad)
  }
  if (
    feedDropPct >= thresholds.feed_crit_drop_pct ||
    (useModelStats && feedDropPct >= thresholds.feed_warn_drop_pct && feedZ >= thresholds.z_crit)
  ) {
    changes.push('FEED_DROP')
    severityRank = Math.max(severityRank, 2)
    scoreParts.push(Math.max(feedDropPct / thresholds.feed_warn_drop_pct, feedZ))
  } else if (
    feedDropPct >= thresholds.feed_warn_drop_pct ||
    (useModelStats && feedDropPct >= 5.5 && feedZ >= thresholds.z_warn)
  ) {
    changes.push('FEED_DROP')
    severityRank = Math.max(severityRank, 1)
    scoreParts.push(Math.max(feedDropPct / thresholds.feed_warn_drop_pct, feedZ))
  }

  // 3. Mortality spike
  const deadRatio = deaths7dAvg > 0 ? dead / deaths7dAvg : dead
  if (
    dead >= Math.trunc(thresholds.dead_min_count) &&
    (deaths7dAvg === 0 || dead >= thresholds.dead_warn_mult * deaths7dAvg)
  ) {
    changes.push('MORTALITY_SPIKE')
    if (
      dead >= Math.trunc(thresholds.dead_crit_count) ||
      (deaths7dAvg > 0 && dead >= thresholds.dead_crit_mult * deaths7dAvg)
    ) {
      severityRank = Math.max(severityRank, 2)
    } else {
      severityRank = Math.max(severityRank, 1)
    }
    scoreParts.push(Math.min(10.0, deadRatio))
  }

  const severity: AnomalySeverity =
    severityRank === 2 ? 'CRITICAL' : severityRank === 1 ? 'WARNING' : 'NONE'
  const score = scoreParts.length > 0 ? Math.round(Math.max(...scoreParts) * 100) / 100 : 0

  return {
    triggered: severityRank > 0,
    severity,
    score,
    changes,
    metrics: {
      hdp: round2(hdp),
      expected_hdp: round2(expectedHdp),
      hdp_drop: expectedHdp !== null ? round2(hdpDrop) : null,
      feed_per_bird_g: round2(feedG),
      expected_feed_g: round2(adjustedExpectedFeedG),
      feed_drop_pct: adjustedExpectedFeedG !== null ? round2(feedDropPct) : null,
      dead,
      deaths_7d_avg: round2(deaths7dAvg),
      temp_max_c: round2(tempVal),
    },
    model_version: modelVersion,
  }
}

export function summarizeChangesId(result: AnomalyResult): string {
  const parts: string[] = []
  if (result.changes.includes('HDP_DROP')) {
    const drop = result.metrics.hdp_drop
    parts.push(
      drop != null
        ? `Produksi telur (HDP) turun ${drop.toFixed(1)}% dari kebiasaan`
        : 'Produksi telur turun',
    )
  }
  if (result.changes.includes('FEED_DROP')) {
    const drop = result.metrics.feed_drop_pct
    parts.push(
      drop != null ? `Pakan per ekor turun ${drop.toFixed(1)}%` : 'Konsumsi pakan turun',
    )
  }
  if (result.changes.includes('MORTALITY_SPIKE')) {
    parts.push(`Kematian ayam melonjak (${result.metrics.dead} ekor)`)
  }
  return parts.length > 0 ? parts.join('; ') : 'Perubahan produksi terdeteksi'
}
