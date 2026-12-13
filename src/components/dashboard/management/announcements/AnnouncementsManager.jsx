import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Pencil, Play, Square, Trash2, ImagePlus, X, Smartphone, Monitor, Loader2, ArrowLeft } from 'lucide-react';
import {
  getAnnouncements, createAnnouncement, updateAnnouncement,
  setAnnouncementStatus, deleteAnnouncement, uploadAnnouncementImage,
} from '../../../../services/adminService';
import { useNotification } from '../../../ui/NotificationProvider';

/**
 * In-app announcements: full-screen promo cards shown in the LUNEST app (iOS, Android, web/PWA).
 * Create → save as draft or make live; edit while live (people who closed it see the new version);
 * stop or delete at any time. Changes reach the apps the next time they open or return to Home.
 */

const NAVY = '#010135';
const BG_SWATCHES = ['#E0E9FF', '#010135', '#FFFFFF', '#F4F1EA', '#E8A93A', '#0E7C66', '#FDE2E4', '#1B1C4B'];
const ROUTES = [
  { label: 'No button link', value: '' },
  { label: 'Home (listings)', value: '/' },
  { label: 'Invite & earn (referrals)', value: '/referrals' },
  { label: 'Wallet', value: '/wallet' },
  { label: 'My coupons', value: '/coupons' },
  { label: 'Identity verification (KYC)', value: '/kyc-verification' },
  { label: 'Become a host', value: '/landlord-request' },
  { label: 'Help Centre', value: '/help-center' },
];

const EMPTY = {
  title: '', body: '', imageUrl: '',
  backgroundType: 'color', backgroundColor: '#E0E9FF', backgroundImageUrl: '',
  textColor: NAVY, buttonColor: NAVY, buttonTextColor: '#FFFFFF',
  ctaLabel: '', ctaUrl: '',
  audience: 'ALL', platforms: ['ios', 'android', 'web'], frequency: 'ONCE',
  startsAt: '', endsAt: '', priority: 0,
};

const STATUS_STYLE = {
  LIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DRAFT: 'bg-slate-100 text-slate-600 ring-slate-200',
  STOPPED: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const toLocalInput = (d) => {
  if (!d) return '';
  const x = new Date(d);
  if (isNaN(x)) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Shrink a picked image in the browser (max 1600px, JPEG/PNG) so uploads stay small. */
async function fileToDataUrl(file) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP or GIF picture');
  if (file.type === 'image/gif') {
    if (file.size > 5 * 1024 * 1024) throw new Error('GIFs must be under 5 MB');
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This picture could not be read')); i.src = url; });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = file.type === 'image/png';
    return canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ─── Preview: the same card the app shows ────────────────────────────────────
export function AnnouncementPreview({ a, compact = false }) {
  const bg = a.backgroundType === 'image' && a.backgroundImageUrl
    ? { backgroundImage: `url("${a.backgroundImageUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: a.backgroundColor || '#E0E9FF' };
  const w = compact ? 120 : 300;
  const s = w / 300;
  return (
    <div className="relative mx-auto overflow-hidden bg-slate-300" style={{ width: w, height: 620 * s, borderRadius: 38 * s, border: `${Math.max(2, 7 * s)}px solid #0f172a` }}>
      <div className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden" style={{ top: 30 * s, borderTopLeftRadius: 26 * s, borderTopRightRadius: 26 * s, ...bg }}>
        <div className="flex justify-end" style={{ padding: `${16 * s}px ${16 * s}px 0` }}>
          <div className="flex items-center justify-center rounded-full" style={{ width: 30 * s, height: 30 * s, backgroundColor: a.textColor || NAVY }}>
            <X style={{ width: 14 * s, height: 14 * s, color: a.backgroundType === 'image' ? '#fff' : (a.backgroundColor || '#fff') }} strokeWidth={2.5} />
          </div>
        </div>
        <div className="flex flex-1 flex-col" style={{ padding: `${6 * s}px ${20 * s}px ${18 * s}px`, color: a.textColor || NAVY }}>
          <div className="font-bold leading-tight" style={{ fontSize: 22 * s }}>{a.title || 'Your headline'}</div>
          {(a.body || !compact) && <div className="leading-snug" style={{ fontSize: 13 * s, marginTop: 10 * s, opacity: 0.9, whiteSpace: 'pre-line' }}>{a.body || 'A short message about the offer or news.'}</div>}
          <div className="flex-1 flex items-center justify-center" style={{ marginTop: 14 * s, marginBottom: 14 * s }}>
            {a.imageUrl ? (
              <img src={a.imageUrl} alt="" className="w-full object-cover" style={{ maxHeight: 260 * s, borderRadius: 14 * s }} />
            ) : null}
          </div>
          {a.ctaLabel ? (
            <div className="flex items-center justify-center font-bold" style={{ height: 46 * s, borderRadius: 12 * s, fontSize: 15 * s, backgroundColor: a.buttonColor || NAVY, color: a.buttonTextColor || '#fff' }}>
              {a.ctaLabel}
            </div>
          ) : null}
          <div className="mx-auto rounded-full" style={{ width: 70 * s, height: 4 * s, marginTop: 14 * s, backgroundColor: a.textColor || NAVY, opacity: 0.35 }} />
        </div>
      </div>
    </div>
  );
}

// ─── Small form pieces ────────────────────────────────────────────────────────
const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-xs font-bold text-slate-700 font-aeonik mb-1.5">{label}</span>
    {children}
    {hint ? <span className="block text-[11px] text-slate-400 mt-1">{hint}</span> : null}
  </label>
);
const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

const ColorInput = ({ value, onChange, swatches }) => (
  <div className="flex flex-wrap items-center gap-2">
    {(swatches || []).map((c) => (
      <button key={c} type="button" onClick={() => onChange(c)} title={c}
        className={`h-7 w-7 rounded-full border ${value?.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-indigo-500 ring-offset-2' : 'border-slate-300'}`} style={{ backgroundColor: c }} />
    ))}
    <input type="color" value={value || '#000000'} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5" />
    <input value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono" />
  </div>
);

function ImagePicker({ value, onChange, label }) {
  const notify = useNotification();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const url = await uploadAnnouncementImage(dataUrl);
      if (!url) throw new Error('Upload failed');
      onChange(url);
    } catch (err) {
      notify.error('Picture not uploaded', err?.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-3">
      {value ? (
        <div className="relative">
          <img src={value} alt="" className="h-16 w-16 rounded-xl object-cover border border-slate-200" />
          <button type="button" onClick={() => onChange('')} className="absolute -right-2 -top-2 rounded-full bg-white p-0.5 shadow ring-1 ring-slate-200" title="Remove"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : null}
      <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:border-indigo-400 hover:text-indigo-600 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
        {busy ? 'Uploading…' : value ? `Change ${label}` : `Upload ${label}`}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pick} />
      </label>
    </div>
  );
}

// ─── Editor ──────────────────────────────────────────────────────────────────
export function AnnouncementEditor({ initial, onClose, onSaved }) {
  const notify = useNotification();
  const [a, setA] = useState(() => ({ ...EMPTY, ...initial, startsAt: toLocalInput(initial?.startsAt), endsAt: toLocalInput(initial?.endsAt) }));
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setA((p) => ({ ...p, [k]: v }));
  const isNew = !initial?._id;
  const isLive = initial?.status === 'LIVE';
  const customRoute = a.ctaUrl && !ROUTES.some((r) => r.value === a.ctaUrl);

  const payload = () => ({
    ...a,
    startsAt: a.startsAt ? new Date(a.startsAt).toISOString() : null,
    endsAt: a.endsAt ? new Date(a.endsAt).toISOString() : null,
    priority: Number(a.priority) || 0,
  });

  const save = async (goLive) => {
    if (!a.title.trim()) return notify.error('Add a title', 'Every announcement needs a headline.');
    if (!a.platforms.length) return notify.error('Choose where to show it', 'Pick at least one: iOS, Android or Web.');
    if (a.ctaLabel && !a.ctaUrl) return notify.warning('Button has no link', 'The button will just close the announcement.');
    setSaving(true);
    try {
      let saved;
      if (isNew) {
        saved = await createAnnouncement({ ...payload(), status: goLive ? 'LIVE' : 'DRAFT' });
      } else {
        saved = await updateAnnouncement(initial._id, payload());
        if (goLive && saved?.status !== 'LIVE') saved = await setAnnouncementStatus(initial._id, 'LIVE');
      }
      notify.success(goLive || isLive ? 'Announcement is live' : 'Draft saved', goLive || isLive ? 'It shows in the app the next time people open it.' : 'Make it live whenever you are ready.');
      onSaved(saved);
    } catch (err) {
      notify.error('Not saved', err?.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onClose} className="inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" />All announcements</button>
        <div className="flex gap-2">
          {!isLive && (
            <button disabled={saving} onClick={() => save(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Save draft</button>
          )}
          <button disabled={saving} onClick={() => save(true)} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: NAVY }}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {isLive ? 'Update live announcement' : 'Save & make live'}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900 font-aeonik">{isNew ? 'New announcement' : 'Edit announcement'}</h2>

          <Field label="Title"><input className={inputCls} maxLength={120} value={a.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Your first stay, 10% off" /></Field>
          <Field label="Message" hint={`${a.body.length}/600`}><textarea className={`${inputCls} min-h-[90px]`} maxLength={600} value={a.body} onChange={(e) => set('body', e.target.value)} placeholder="One or two short sentences." /></Field>
          <Field label="Picture (optional)" hint="Shown inside the card — campaign artwork, a property, a logo."><ImagePicker value={a.imageUrl} onChange={(v) => set('imageUrl', v)} label="picture" /></Field>

          <div className="rounded-xl bg-slate-50 p-4 space-y-4">
            <div className="flex gap-2">
              {['color', 'image'].map((t) => (
                <button key={t} type="button" onClick={() => set('backgroundType', t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${a.backgroundType === t ? 'bg-white text-slate-900 shadow ring-1 ring-slate-200' : 'text-slate-500'}`}>
                  {t === 'color' ? 'Colour background' : 'Picture background'}
                </button>
              ))}
            </div>
            {a.backgroundType === 'color'
              ? <ColorInput value={a.backgroundColor} onChange={(v) => set('backgroundColor', v)} swatches={BG_SWATCHES} />
              : <ImagePicker value={a.backgroundImageUrl} onChange={(v) => set('backgroundImageUrl', v)} label="background" />}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Text colour"><ColorInput value={a.textColor} onChange={(v) => set('textColor', v)} swatches={[NAVY, '#FFFFFF', '#111111']} /></Field>
              <Field label="Button colour"><ColorInput value={a.buttonColor} onChange={(v) => set('buttonColor', v)} swatches={[NAVY, '#111111', '#FFFFFF']} /></Field>
              <Field label="Button text"><ColorInput value={a.buttonTextColor} onChange={(v) => set('buttonTextColor', v)} swatches={['#FFFFFF', NAVY]} /></Field>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Button label (optional)"><input className={inputCls} maxLength={40} value={a.ctaLabel} onChange={(e) => set('ctaLabel', e.target.value)} placeholder="e.g. Book now" /></Field>
            <Field label="Button opens" hint="An app screen, or a web link starting with https://">
              <select className={inputCls} value={customRoute ? '__custom' : a.ctaUrl} onChange={(e) => set('ctaUrl', e.target.value === '__custom' ? 'https://' : e.target.value)}>
                {ROUTES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                <option value="__custom">Web link or other screen…</option>
              </select>
              {customRoute && <input className={`${inputCls} mt-2`} value={a.ctaUrl} onChange={(e) => set('ctaUrl', e.target.value)} placeholder="https://lunest.app/…" />}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Who sees it">
              <select className={inputCls} value={a.audience} onChange={(e) => set('audience', e.target.value)}>
                <option value="ALL">Everyone</option><option value="GUEST">Guests</option><option value="HOST">Hosts</option>
              </select>
            </Field>
            <Field label="How often">
              <select className={inputCls} value={a.frequency} onChange={(e) => set('frequency', e.target.value)}>
                <option value="ONCE">Once per person</option><option value="EVERY_OPEN">Every time the app opens</option>
              </select>
            </Field>
            <Field label="Priority" hint="Higher shows first">
              <input type="number" min={-100} max={100} className={inputCls} value={a.priority} onChange={(e) => set('priority', e.target.value)} />
            </Field>
          </div>

          <Field label="Where">
            <div className="flex flex-wrap gap-2">
              {[['ios', 'iOS', Smartphone], ['android', 'Android', Smartphone], ['web', 'Web / PWA', Monitor]].map(([k, l, icon]) => {
                const on = a.platforms.includes(k);
                return (
                  <button key={k} type="button" onClick={() => set('platforms', on ? a.platforms.filter((p) => p !== k) : [...a.platforms, k])}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}>
                    {React.createElement(icon, { className: 'h-3.5 w-3.5' })}{l}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start (optional)" hint="Empty = as soon as it is live"><input type="datetime-local" className={inputCls} value={a.startsAt} onChange={(e) => set('startsAt', e.target.value)} /></Field>
            <Field label="End (optional)" hint="Empty = until you stop it"><input type="datetime-local" className={inputCls} value={a.endsAt} onChange={(e) => set('endsAt', e.target.value)} /></Field>
          </div>
        </div>

        <div className="lg:sticky lg:top-4 self-start space-y-2">
          <div className="text-center text-xs font-bold uppercase tracking-wide text-slate-400">Live preview</div>
          <AnnouncementPreview a={a} />
          {isLive && <p className="text-center text-[11px] text-slate-500">Edits to the content show again to people who already closed it.</p>}
        </div>
      </div>
    </div>
  );
}

// ─── List ────────────────────────────────────────────────────────────────────
export default function AnnouncementsManager() {
  const notify = useNotification();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [editing, setEditing] = useState(null); // null | {} (new) | announcement
  const [busyId, setBusyId] = useState(null);

  // notify is rebuilt on every render; keep it in a ref so loading runs once, not in a loop.
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const load = useCallback(async () => {
    setLoading(true);
    try { setItems(await getAnnouncements()); }
    catch (err) { notifyRef.current.error('Could not load announcements', err?.response?.data?.message || err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => items.filter((a) => filter === 'ALL' || a.status === filter), [items, filter]);
  const counts = useMemo(() => items.reduce((m, a) => ({ ...m, [a.status]: (m[a.status] || 0) + 1 }), {}), [items]);

  const changeStatus = async (a, status) => {
    setBusyId(a._id);
    try {
      const saved = await setAnnouncementStatus(a._id, status);
      setItems((list) => list.map((x) => (x._id === a._id ? saved : x)));
      notify.success(status === 'LIVE' ? 'Announcement is live' : 'Announcement stopped', status === 'LIVE' ? 'It shows in the app the next time people open it.' : 'It no longer shows in the app.');
    } catch (err) {
      notify.error('Not changed', err?.response?.data?.message || err.message);
    } finally { setBusyId(null); }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"? This cannot be undone.`)) return;
    setBusyId(a._id);
    try {
      await deleteAnnouncement(a._id);
      setItems((list) => list.filter((x) => x._id !== a._id));
      notify.success('Announcement deleted', '');
    } catch (err) {
      notify.error('Not deleted', err?.response?.data?.message || err.message);
    } finally { setBusyId(null); }
  };

  if (editing) {
    return <AnnouncementEditor initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 font-aeonik">In-app announcements</h1>
          <p className="text-sm text-slate-500">Promo cards shown in the LUNEST app on iOS, Android and web. Make them live, edit them while live, or stop them any time.</p>
        </div>
        <button onClick={() => setEditing({})} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white" style={{ backgroundColor: NAVY }}>
          <Plus className="h-4 w-4" />New announcement
        </button>
      </div>

      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 w-fit">
        {[['ALL', 'All'], ['LIVE', 'Live'], ['DRAFT', 'Drafts'], ['STOPPED', 'Stopped']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${filter === k ? 'bg-white text-slate-900 shadow' : 'text-slate-500'}`}>
            {l}{k !== 'ALL' && counts[k] ? ` · ${counts[k]}` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <p className="font-bold text-slate-700">No announcements {filter !== 'ALL' ? `(${filter.toLowerCase()})` : 'yet'}</p>
          <p className="mt-1 text-sm text-slate-500">Create one to show an offer or news in the app.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((a) => (
            <div key={a._id} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="shrink-0"><AnnouncementPreview a={a} compact /></div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="truncate font-bold text-slate-900">{a.title}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${STATUS_STYLE[a.status]}`}>{a.status}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{a.body}</p>
                <div className="mt-2 min-w-0 space-y-0.5 break-words text-[11px] text-slate-500">
                  <div>{a.audience === 'ALL' ? 'Everyone' : a.audience === 'GUEST' ? 'Guests' : 'Hosts'} · {a.platforms.map((p) => (p === 'ios' ? 'iOS' : p === 'android' ? 'Android' : 'Web')).join(', ')}</div>
                  <div>{a.frequency === 'ONCE' ? 'Once per person' : 'Every app open'}{a.startsAt ? ` · from ${fmt(a.startsAt)}` : ''}{a.endsAt ? ` · until ${fmt(a.endsAt)}` : ''}</div>
                  <div className="truncate" title={a.updatedBy || ''}>Updated {fmt(a.updatedAt)}{a.updatedBy && !String(a.updatedBy).startsWith('det:') ? ` by ${a.updatedBy}` : ''}</div>
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <button onClick={() => setEditing(a)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"><Pencil className="h-3.5 w-3.5" />Edit</button>
                  {a.status === 'LIVE' ? (
                    <button disabled={busyId === a._id} onClick={() => changeStatus(a, 'STOPPED')} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Square className="h-3.5 w-3.5" />Stop</button>
                  ) : (
                    <button disabled={busyId === a._id} onClick={() => changeStatus(a, 'LIVE')} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><Play className="h-3.5 w-3.5" />Make live</button>
                  )}
                  <button disabled={busyId === a._id} onClick={() => remove(a)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-400 hover:text-rose-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
