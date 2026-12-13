import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from '../../api/client';

/**
 * App Events: important things that happen in the LUNEST apps (iOS, Android, web/PWA):
 * sign-ins, sign-ups, payments, bookings, identity checks, listings, announcements,
 * updates and errors. Newest first, refreshes every 30 seconds. Kept for 90 days.
 */

const LABELS = {
  app_open: 'Opened the app',
  app_foreground: 'Came back to the app',
  login_success: 'Signed in',
  login_failed: 'Sign-in failed',
  logout: 'Signed out',
  signup_started: 'Started sign-up',
  signup_completed: 'Verified email (sign-up done)',
  announcements_checked: 'Checked announcements',
  announcement_already_seen: 'Announcement already seen',
  announcements_check_failed: 'Announcements could not load',
  announcement_shown: 'Saw an announcement',
  announcement_closed: 'Closed an announcement',
  announcement_button: 'Tapped announcement button',
  update_prompt_shown: 'Update prompt shown',
  update_later: 'Chose "Later" on update',
  update_restart: 'Restarted to update',
};

const label = (event) => {
  if (LABELS[event]) return LABELS[event];
  const m = String(event).match(/^(.*)_(ok|failed)$/);
  const base = (m ? m[1] : event).replace(/_/g, ' ');
  const text = base.charAt(0).toUpperCase() + base.slice(1);
  return m ? `${text}${m[2] === 'failed' ? ' — failed' : ''}` : text;
};

const LEVEL_STYLE = {
  ERROR: 'bg-rose-50 text-rose-700 ring-rose-200',
  WARN: 'bg-amber-50 text-amber-800 ring-amber-200',
  INFO: 'bg-slate-50 text-slate-600 ring-slate-200',
  DEBUG: 'bg-slate-50 text-slate-500 ring-slate-200',
};

const when = (v) => (v ? new Date(v).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) : '—');

const deviceText = (d = {}) => {
  const platform = d.platform === 'ios' ? 'iOS' : d.platform === 'android' ? 'Android' : d.platform === 'web' ? (d.installed ? 'Web app' : 'Website') : '';
  return [d.model, d.os, platform && `· ${platform}`, d.browser && d.platform === 'web' ? `(${d.browser})` : '', d.expoGo ? '· Expo Go' : '']
    .filter(Boolean).join(' ') || 'Unknown device';
};

const detailText = (details = {}) => {
  const entries = Object.entries(details).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return '';
  return entries.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ');
};

export default function AppEvents() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [event, setEvent] = useState('');
  const [level, setLevel] = useState('');
  const [platform, setPlatform] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const limit = 50;
  const searchTimer = useRef(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/app-events', { params: { page, limit, event: query || undefined, level: level || undefined, platform: platform || undefined } });
      const body = res.data?.body || {};
      setRows(body.items || []);
      setTotal(body.total || 0);
      setError('');
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not load app events.');
    } finally {
      setLoading(false);
    }
  }, [page, query, level, platform]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    return () => clearInterval(t);
  }, [load]);

  const onSearch = (value) => {
    setEvent(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => { setPage(1); setQuery(value.trim()); }, 400);
  };

  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <section className="space-y-4" aria-label="App events">
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">App events</h2>
            <p className="text-sm text-gray-500">Sign-ins, payments, bookings, identity checks, announcements, updates and errors from the apps. Kept for 90 days.</p>
          </div>
          <button type="button" onClick={load} disabled={loading} className="shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:opacity-50">
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input value={event} onChange={(e) => onSearch(e.target.value)} placeholder="Search events (e.g. payment, login)" aria-label="Search events" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm lg:col-span-2" />
          <select value={level} onChange={(e) => { setPage(1); setLevel(e.target.value); }} aria-label="Level" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm">
            <option value="">All levels</option><option value="ERROR">Errors</option><option value="WARN">Warnings</option><option value="INFO">Info</option>
          </select>
          <select value={platform} onChange={(e) => { setPage(1); setPlatform(e.target.value); }} aria-label="Platform" className="min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm">
            <option value="">All platforms</option><option value="ios">iOS</option><option value="android">Android</option><option value="web">Web / PWA</option>
          </select>
        </div>
        <p className="text-xs text-gray-500">{total.toLocaleString()} events{updatedAt ? ` · updated ${when(updatedAt)} (Lagos time)` : ''}</p>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {!loading && !rows.length && !error && (
          <p className="p-6 text-sm text-gray-500">No events yet. They appear as people use the updated apps.</p>
        )}
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.id} className="grid grid-cols-1 gap-1 p-4 md:grid-cols-[170px_minmax(0,1fr)_minmax(0,220px)] md:gap-4">
              <div className="text-xs text-gray-500 md:pt-0.5">{when(r.at)}</div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${LEVEL_STYLE[r.level] || LEVEL_STYLE.INFO}`}>{r.level}</span>
                  <span className="font-medium text-gray-900">{label(r.event)}</span>
                  <code className="truncate text-[11px] text-gray-400">{r.event}</code>
                </div>
                {detailText(r.details) && <p className="mt-1 break-words text-xs text-gray-500">{detailText(r.details)}</p>}
                <p className="mt-1 break-words text-xs text-gray-500">{deviceText(r.device)}{r.ip ? ` · ${r.ip}` : ''}</p>
              </div>
              <div className="min-w-0 text-sm">
                {r.user ? (
                  <>
                    <p className="truncate font-medium text-gray-900" title={r.user.name}>{r.user.name || 'Unnamed user'}</p>
                    <p className="truncate text-xs text-gray-500" title={r.user.email}>{r.user.email}</p>
                  </>
                ) : <p className="text-xs text-gray-400">Signed out</p>}
              </div>
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-3 text-sm">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <span className="text-gray-500">Page {page} of {pages}</span>
            <button type="button" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>
    </section>
  );
}
