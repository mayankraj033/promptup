import { supabase } from '@/lib/db/client'

/**
 * An offline replay may repeat an insert whose acknowledgement was lost.
 * Only accept a duplicate if the original row belongs to this user and chat.
 * Ordinary online inserts continue to use the database's UUID default.
 */
export async function insertOwnedRow(
  table: 'chats' | 'messages',
  row: { owner_id: string; chat_id?: string; [key: string]: unknown },
  id?: string
) {
  const { data, error } = await supabase
    .from(table)
    .insert(id ? { ...row, id } : row)
    .select('*')
    .single()

  if (!error) return data
  if (!id || error.code !== '23505') throw error

  let query = supabase.from(table).select('*').eq('id', id).eq('owner_id', row.owner_id)
  if (table === 'messages') query = query.eq('chat_id', row.chat_id)
  const existing = await query.maybeSingle()
  if (existing.error) throw existing.error
  if (!existing.data) throw error
  return existing.data
}
