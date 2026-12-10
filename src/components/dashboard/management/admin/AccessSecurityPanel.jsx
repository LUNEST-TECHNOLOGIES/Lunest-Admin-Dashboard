import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdRefresh } from 'react-icons/md';
import apiClient from '../../../../api/client';
import { getAuditLogs } from '../../../../services/adminService';

const REFRESH_MS = 60000;

const healthUrl = () => String(apiClient.defaults.baseURL || '').replace(/\/v1\/?$/, '') + '/health';
const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—');
const when = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return date.toLocaleString();
};

const StatCard = ({ label, value, hint, tone = 'slate', loading }) => {
  const tones = {
    slate: 'text-slate-900',
    green: 'text-emerald-600',
    red: 'text-rose-600',
    amber: 'text-amber-600',
  };
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      {loading ? (
        <div className="mt-2 h-7 w-20 rounded-md bg-slate-100 animate-pulse" />
      ) : (
        <p className={`mt-1 text-2xl font-black ${tones[tone] || tones.slate}`}>{value}</p>
      )}
      {hint && <p className="mt-1 text-[11px] text-slate-400 truncate">{hint}</p>}
    </div>
  );
};

const SectionError = ({ message }) => (
  <p className="text-xs text-rose-600 bg-rose-50 rounded-lg px-3 py-2">{message}</p>
);

const settle = (result) => (result.status === 'fulfilled' ? { data: result.value, error: null } : { data: null, error: result.reason });
const errorText = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

const AccessSecurityPanel = () => {
  const [state, setState] = useState({ health: null, stats: null, traffic: null, sessions: null, events: null });
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const started = performance.now();
    const results = await Promise.allSettled([
      fetch(healthUrl(), { cache: 'no-store' }).then(async (res) => ({
        ok: res.ok,
        latency: Math.round(performance.now() - started),
        body: await res.json().catch(() => ({})),
      })),
      apiClient.get('/admin/stats').then((res) => res.data?.body || res.data?.data || {}),
      apiClient.get('/admin/analytics/website', { params: { days: 7 } }).then((res) => res.data?.data || {}),
      apiClient.post('/sessions/list', {}).then((res) => res.data?.body || res.data?.data || []),
      getAuditLogs({ limit: 8, search: 'login' }).then((res) => res.body || []),
    ]);
    if (!mounted.current) return;
    const [health, stats, traffic, sessions, events] = results.map(settle);
    setState({ health, stats, traffic, sessions, events });
    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_MS);
    return () => {
      mounted.current = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const { health, stats, traffic, sessions, events } = state;
  const apiUp = health?.data?.ok && health.data.body?.status === 'ok';
  const dbUp = health?.data?.body?.database === 'connected';
  const users = stats?.data?.users || {};
  const sessionList = Array.isArray(sessions?.data) ? sessions.data : [];
  const eventList = Array.isArray(events?.data) ? events.data : [];
  const t = traffic?.data || {};

  return (
    <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-1">Access & Security Controls</h3>
          <p className="text-xs text-slate-500">
            API health, traffic, users and sign-in sessions. Refreshes every minute.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200"
        >
          <MdRefresh /> {updatedAt ? `Updated ${updatedAt.toLocaleTimeString()}` : 'Refresh'}
        </button>
      </div>

      {/* API health */}
      <div>
        <h4 className="text-xs font-bold text-slate-700 mb-2">API health</h4>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard loading={loading} label="API status" value={health?.error ? 'Unreachable' : apiUp ? 'Online' : 'Degraded'} tone={apiUp ? 'green' : 'red'} hint={health?.data?.body?.version} />
          <StatCard loading={loading} label="Database" value={dbUp ? 'Connected' : health?.data ? 'Down' : '—'} tone={dbUp ? 'green' : 'red'} />
          <StatCard loading={loading} label="Response time" value={health?.data ? `${health.data.latency} ms` : '—'} tone={health?.data?.latency > 1500 ? 'amber' : 'slate'} />
          <StatCard loading={loading} label="Revision" value={(health?.data?.body?.revision || '—').slice(0, 7)} hint={health?.data?.body?.timestamp ? `Server time ${new Date(health.data.body.timestamp).toLocaleTimeString()}` : undefined} />
        </div>
      </div>

      {/* Traffic & users */}
      <div>
        <h4 className="text-xs font-bold text-slate-700 mb-2">Traffic & users (last 7 days)</h4>
        {traffic?.error && <SectionError message={`Website analytics: ${errorText(traffic.error, 'unavailable')}`} />}
        {stats?.error && <SectionError message={`User stats: ${errorText(stats.error, 'unavailable')}`} />}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
          <StatCard loading={loading} label="Active now" value={num(t.activeVisitors)} tone="green" hint={`Visitors in the last ${t.activeWindowMinutes || 5} min`} />
          <StatCard loading={loading} label="Visits" value={num(t.visits)} hint={`${num(t.pageViews)} page views`} />
          <StatCard loading={loading} label="Unique visitors" value={num(t.uniqueIpVisitors)} hint={typeof t.bounceRate === 'number' ? `${Math.round(t.bounceRate * 100)}% bounce rate` : undefined} />
          <StatCard loading={loading} label="Total users" value={num(users.total)} hint={`${num(users.hosts)} hosts · ${num(users.guests)} guests`} />
          <StatCard loading={loading} label="Verified users" value={num(users.verified)} tone="green" hint={`${num(users.unverified)} unverified`} />
          <StatCard loading={loading} label="Admins" value={num(users.admins)} />
          <StatCard loading={loading} label="Pending KYC" value={num(stats?.data?.pendingKYC)} tone="amber" />
          <StatCard loading={loading} label="Host applications" value={num(stats?.data?.pendingHostApplications)} tone="amber" />
        </div>
      </div>

      {/* Sessions */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div>
          <h4 className="text-xs font-bold text-slate-700 mb-2">
            Your signed-in sessions {sessions?.data ? `(${sessionList.length})` : ''}
          </h4>
          {sessions?.error && <SectionError message={errorText(sessions.error, 'Sessions unavailable')} />}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {loading && [0, 1].map((i) => <div key={i} className="h-12 m-2 rounded bg-slate-100 animate-pulse" />)}
            {!loading && sessionList.length === 0 && !sessions?.error && (
              <p className="text-xs text-slate-500 p-3">No active sessions.</p>
            )}
            {sessionList.map((s) => (
              <div key={String(s.sessionId)} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {s.deviceName || s.deviceType || 'Device'}
                    {s.isCurrent && <span className="ml-2 text-[10px] font-bold text-emerald-600">THIS DEVICE</span>}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {[s.deviceType, s.ipAddress, s.location].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-slate-700">Active {when(s.lastActivityAt)}</p>
                  <p className="text-[10px] text-slate-400">Signed in {when(s.loginAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-700 mb-2">Recent sign-in activity</h4>
          {events?.error && <SectionError message={errorText(events.error, 'Activity unavailable')} />}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {loading && [0, 1, 2].map((i) => <div key={i} className="h-10 m-2 rounded bg-slate-100 animate-pulse" />)}
            {!loading && eventList.length === 0 && (
              <p className="text-xs text-slate-500 p-3">No recent sign-in events.</p>
            )}
            {eventList.map((e) => (
              <div key={e.id} className="p-3">
                <div className="flex justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 truncate">{e.action || e.type}</p>
                  <p className="text-[10px] text-slate-400 shrink-0">{when(e.timestamp)}</p>
                </div>
                <p className="text-[11px] text-slate-500 truncate">{e.user}{e.userEmail ? ` · ${e.userEmail}` : ''}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccessSecurityPanel;
