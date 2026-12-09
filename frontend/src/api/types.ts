import type { Role, SessionUser } from '../auth/storage'

export type User = SessionUser

export interface FarmProfile {
  id: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  egg_weight_g: number
  eggs_per_tray: number
  feed_low_days: number
  timezone: string
  created_at: string
}

export interface Flock {
  id: string
  house_id: string
  breed: string
  placement_date: string
  initial_bird_count: number
  is_active: boolean
  live_birds: number
}

export interface House {
  id: string
  name: string
  capacity: number
  is_active: boolean
  active_flock: Flock | null
  /** Eggs laid today are withheld until this day (treatment withdrawal period). */
  withdrawal_until?: string | null
}

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Pemilik',
  WORKER: 'Pekerja',
}

/** Daily record as the owner sees it (GET /api/records). */
export interface OwnerRecord {
  id: string
  house_id: string
  house_name: string
  record_date: string
  eggs_good: number
  eggs_cracked: number
  eggs_rejected: number
  eggs_dirty: number
  feed_kg: string // decimal as text
  feed_batch_id?: string | null
  water_liters: string | null
  dead: number
  culled: number
  notes: string
  version: number
  created_by_name: string
  updated_by_name: string
  server_updated_at: string
  live_birds: number
  hdp: number
  feed_per_bird_g: number
  photo_count: number
  weather?: DailyWeather | null
}

export interface DailyWeather {
  weather_date: string
  temp_max_c: number | null
  temp_min_c: number | null
  humidity_pct: number | null
  rain_mm: number | null
}

export interface FeedBatch {
  id: string
  feed_type: string
  supplier: string
  batch_code: string
  received_date: string
  quantity_kg: string
  used_kg: string
  remaining_kg: string
  price_total: string | null
  expiry_date: string | null
  notes: string
}

export interface ServerPhoto {
  id: string
  kind: 'TRAY' | 'HEALTH' | 'BIOSECURITY'
  house_id: string | null
  record_date: string | null
  tray_category: 'GOOD_REMAINDER' | 'CRACKED' | 'DIRTY' | null
  label_count: number | null
  observation_id: string | null
  biosecurity_id?: string | null
  taken_at: string
}

export interface BiosecurityActivity {
  id: string
  house_id: string | null
  house_name: string | null
  activity_type: import('../lib/labels').BiosecurityType
  performed_at: string
  product_used: string
  notes: string
  created_by_name: string
  photo_ids: string[]
  source: 'BIOSECURITY' | 'VACCINATION'
}

export interface DisinfectionStatus {
  house_id: string
  house_name: string
  last_disinfection_at: string | null
  days_since_disinfection: number | null
}

export interface BiosecurityHistory {
  activities: BiosecurityActivity[]
  disinfection_status: DisinfectionStatus[]
}

export interface AlertFollowup {
  id: string
  action: string
  actor_name: string
  performed_at: string
}

export interface OwnerAlert {
  id: string
  house_id: string
  house_name: string
  flock_id: string
  record_id: string
  record_date: string
  severity: 'WARNING' | 'CRITICAL'
  status: 'NEW' | 'SEEN' | 'FORWARDED' | 'CLOSED'
  summary: string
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
  ranked_causes: Array<{
    code: string
    name_id: string
    category: string
    summary_id: string
    relative_score: number
    matched_signs: string[]
  }>
  urgent_mortality: boolean
  heading: string
  disclaimer: string
  draft_notice: string
  urgent_notice: string
  forwarded_via: 'WHATSAPP' | 'EMAIL' | 'OTHER' | null
  vet_advice: string
  outcome_code: string | null
  outcome_note: string
  treatment_id: string | null
  seen_at: string | null
  forwarded_at: string | null
  closed_at: string | null
  created_at: string
  followups?: AlertFollowup[]
  retrained_model_version?: string
}

export interface ConditionsCatalog {
  source: string
  status: string
  reviewed_by: string
  reviewed_on: string
  disclaimer: string
  draft_notice: string
  conditions: Array<{ code: string; name_id: string; category: string }>
}

/** A health observation as the owner sees it (UC14). */
export interface OwnerObservation {
  id: string
  house_id: string
  house_name: string
  observed_at: string
  symptoms: string[]
  other_symptoms: string
  affected_count: number | null
  notes: string
  status: 'NEW' | 'SEEN' | 'FORWARDED' | 'CLOSED'
  forwarded_via: 'WHATSAPP' | 'EMAIL' | 'OTHER' | null
  vet_advice: string
  seen_at: string | null
  forwarded_at: string | null
  closed_at: string | null
  created_by_name: string
  photo_ids: string[]
}

export interface Vaccination {
  id: string
  house_id: string
  house_name: string
  scheduled_date: string
  vaccine_name: string
  method: import('../lib/labels').VaccineMethod
  notes: string
  status: 'SCHEDULED' | 'OVERDUE' | 'DONE'
  done_at: string | null
  done_by_name: string | null
  done_note: string
}

export interface Treatment {
  id: string
  house_id: string
  house_name: string
  medicine_name: string
  dose: string
  start_date: string
  end_date: string
  withdrawal_days: number
  notes: string
  sellable_from: string
  phase: 'PLANNED' | 'GIVING' | 'WITHDRAWAL' | 'FINISHED'
}

export interface EggStock {
  lines: { grade: import('../lib/labels').EggGrade; eggs: number; kg: number; sellable: boolean }[]
  egg_weight_g: number
}

export interface StockMovement {
  date: string
  kind: 'DISPOSAL' | 'COUNT' | 'PURCHASE'
  item: string
  quantity: string
  note: string
  by: string
}

export interface Buyer {
  id: string
  name: string
  phone: string
  notes: string
  is_active: boolean
}

export interface Sale {
  id: string
  sale_date: string
  buyer_id: string
  buyer_name: string
  grade: 'GOOD' | 'CRACKED' | 'DIRTY'
  quantity: number
  quantity_estimated: boolean
  weight_kg: string
  price_per_kg: string
  total: string
  notes: string
}

export interface FeedStock {
  stock_kg: string
  per_day_kg: string
  days_left: number | null
  low: boolean
}

export interface WeeklyRow {
  house_id: string | null
  house_name: string
  week_start: string
  days: number
  eggs: number
  hen_days: number
  feed_kg: number
  dead: number
  culled: number
  birds_start: number
  hdp: number | null
  fcr: number | null
  mortality_pct: number | null
  feed_per_bird_g: number | null
}

export interface WeeklyReport {
  weeks: string[]
  rows: WeeklyRow[]
  farm: WeeklyRow[]
  egg_weight_g: number
}

export interface DashboardAlerts {
  feed_low: boolean
  feed_days_left: number | null
  withheld_eggs: number
  overdue_vaccinations: number
  vaccinations_today: number
  new_health_reports: number
  open_conflicts: number
  open_anomaly_alerts?: Array<{
    id: string
    house_name: string
    record_date: string
    severity: 'WARNING' | 'CRITICAL'
    summary: string
  }>
  active_withdrawals?: Array<{
    id: string
    house_name: string
    medicine_name: string
    sellable_from: string
  }>
  week_weather?: {
    days: number
    avg_temp_max_c: number | null
    max_temp_c: number | null
    total_rain_mm: number
  } | null
  anomaly_model?: {
    version: string
    method: string
    trained_at: string | null
  } | null
}
