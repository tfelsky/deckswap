import { createAdminClientOrNull } from '@/lib/supabase/admin'

// Only the configured shop may advertise whether it has listings.
export async function shopIsEmpty(code: string) {
  if (!code || code !== process.env.MYTHIVEX_STORE_CODE) return false
  const admin = createAdminClientOrNull()
  if (!admin) return false
  const { data, error } = await admin.from('show_booths')
    .select('show_stock(item)').eq('code',code).gt('show_stock.units',0)
    .limit(1,{ referencedTable: 'show_stock' }).maybeSingle()
  return !error && data?.show_stock?.length === 0
}
