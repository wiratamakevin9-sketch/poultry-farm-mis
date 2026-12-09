export type TextSize = 'normal' | 'large' | 'xlarge'

const STORAGE_KEY = 'poultry.textSize'

export const TEXT_SIZE_LABELS: Record<TextSize, string> = {
  normal: 'Normal',
  large: 'Besar',
  xlarge: 'Sangat besar',
}

export function loadTextSize(): TextSize {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'normal' || raw === 'large' || raw === 'xlarge') return raw
  } catch {
    // ignore storage errors
  }
  return 'normal'
}

export function applyTextSize(size: TextSize): void {
  document.documentElement.dataset.textSize = size
  try {
    localStorage.setItem(STORAGE_KEY, size)
  } catch {
    // ignore storage errors
  }
}
