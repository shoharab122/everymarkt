// Google Play needs: deleting an account and reporting bad content (supabase-playstore-v14.sql).
// The database checks who is asking and what may be removed. Nothing here is trusted by it.
import { supabase } from '../api.js'
const NOT_READY = /could not find the function|schema cache|does not exist/i
const call = async (fn, args) => {
  if (!supabase) throw new Error('This is not available right now. Please try again later.')
  const { data, error } = await supabase.rpc(fn, args)
  if (!error) return data
  const m = String(error.message || '')
  if (NOT_READY.test(m)) throw new Error('This is being set up. Please email everymarkt.shop@gmail.com and we will do it for you.')
  if (/failed to fetch|network|abort|load failed/i.test(m)) throw new Error('No connection. Check your internet and try again.')
  throw new Error(m && m.length < 200 && !/violates|column|relation|syntax|permission/i.test(m) ? m : 'Something went wrong. Please try again.')
}
// The files themselves (ID photo, shop pictures) are removed through storage, after the database says the account is deleted.
async function removeFiles(files) {
  const by = {}
  for (const f of Array.isArray(files) ? files : []) if (f?.b && f?.n) (by[f.b] = by[f.b] || []).push(f.n)
  for (const b in by) await supabase.storage.from(b).remove(by[b])
}
export const deleteStatus = () => call('account_delete_status')
export const cancelDelete = () => call('account_delete_cancel')
export async function requestDelete() {
  const r = await call('account_delete_request')
  if (r?.status === 'done' && r.files?.length) {
    // if this fails (weak signal), the admin page removes the files later
    try { await removeFiles(r.files); await call('account_files_removed', {}) } catch { /* cleaned up later */ }
  }
  return r || {}
}
export const reportContent = (kind, target, reason, details) => call('report_content', { p_kind: kind, p_target: String(target), p_reason: reason, p_details: details || null })

// ---- admin ----
export async function adminSafety() {
  const r = (await call('admin_safety')) || {}
  for (const x of r.files || []) { try { await removeFiles(x.files); await call('account_files_removed', { p_user: x.user_id }) } catch { /* next time */ } }
  return { waiting: r.waiting || [], reports: r.reports || [], done: r.done || 0 }
}
export const adminFinishDeletion = id => call('admin_finish_deletion', { p_user: id })
export const adminCloseReport = (id, remove) => call('admin_close_report', { p_id: id, p_remove: !!remove })
