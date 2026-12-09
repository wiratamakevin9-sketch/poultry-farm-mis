import type { CompressedPhoto } from '../lib/image'
import type { BiosecurityType } from '../lib/labels'
import type { FarmDb, LocalBiosecurity } from './db'
import { addPhoto } from './photos'

export interface NewBiosecurity {
  house_id: string | null
  activity_type: BiosecurityType
  product_used: string
  notes: string
}

/** Save a biosecurity activity (and optional photo) on the phone. Works offline. */
export async function saveBiosecurity(
  db: FarmDb,
  data: NewBiosecurity,
  photo?: CompressedPhoto | null,
): Promise<LocalBiosecurity> {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const local: LocalBiosecurity = {
    id,
    house_id: data.house_id,
    activity_type: data.activity_type,
    performed_at: now,
    product_used: data.product_used,
    notes: data.notes,
    sync_status: 'pending',
  }
  await db.transaction('rw', db.biosecurity, db.photos, async () => {
    await db.biosecurity.add(local)
    if (photo) {
      await addPhoto(db, {
        kind: 'BIOSECURITY',
        house_id: data.house_id,
        biosecurity_id: id,
        ...photo,
      })
    }
  })
  return local
}
