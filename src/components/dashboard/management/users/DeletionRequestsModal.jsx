import React, { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { Trash2, Clock, CheckCircle2, AlertTriangle, ShieldCheck, History } from 'lucide-react';
import { getDeletionRequests, getDeletionAudit, approveDeletion, rejectDeletion } from '../../../../services/adminService';

/*
 * Account deletion review.
 * Policy: the user can cancel for 7 days (their account is locked meanwhile). After that an
 * admin approves within 30 days of the request, or rejects with a reason the user is emailed.
 * Every step is written to the restricted deletion audit and the admin activity log.
 */

const REASON_LABEL = {
  NOT_USING: "Doesn't use LUNEST any more",
  FOUND_ALTERNATIVE: 'Found another service',
  PRIVACY: 'Privacy concerns',
  TOO_EXPENSIVE: 'Too expensive',
  BAD_EXPERIENCE: 'Had a bad experience',
  OTHER: 'Something else',
};
const EVENT_LABEL = {
  REQUESTED: 'Requested', WEB_REQUEST_EMAILED: 'Web link emailed', CANCELLED: 'Cancelled by user',
  REJECTED: 'Rejected', COMPLETED: 'Deleted', FAILED: 'Deletion failed',
};

const fmt = (d, withTime = false) => (d ? new Date(d).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
}) : '—');
const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

function StatusChip({ r }) {
  if (r.overdue) return <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 border border-rose-100"><AlertTriangle className="w-3.5 h-3.5" />Overdue: was due {fmt(r.dueBy)}</span>;
  if (r.graceOver) return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-100"><CheckCircle2 className="w-3.5 h-3.5" />Ready for review · due {fmt(r.dueBy)}</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 border border-amber-100"><Clock className="w-3.5 h-3.5" />User can cancel until {fmt(r.scheduledFor, true)}</span>;
}

function RequestCard({ r, focused, onDone }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [audit, setAudit] = useState(null);

  const canApprove = r.graceOver && r.canDelete;

  const approve = async () => {
    if (!canApprove || busy) return;
    if (!window.confirm(`Delete ${r.name}'s account now?\n\nTheir profile and personal data will be deleted. Booking and payment records are kept without personal details. This can't be undone.`)) return;
    setBusy('approve'); setError('');
    try { await approveDeletion(r.id); onDone(`${r.name}'s account was deleted (${r.requestId || 'request'}).`); }
    catch (e) { setError(errMsg(e, 'Could not delete the account.')); }
    finally { setBusy(null); }
  };

  const reject = async () => {
    if (!reason.trim() || busy) return;
    setBusy('reject'); setError('');
    try { await rejectDeletion(r.id, reason.trim()); onDone(`Request rejected. ${r.name} was emailed the reason and their account is unlocked.`); }
    catch (e) { setError(errMsg(e, 'Could not reject the request.')); }
    finally { setBusy(null); }
  };

  const toggleAudit = async () => {
    if (audit) return setAudit(null);
    try { const res = await getDeletionAudit(r.id); setAudit(res?.body || []); }
    catch (e) { setError(errMsg(e, 'Could not load the audit trail.')); }
  };

  return (
    <div className={`rounded-2xl border p-5 ${focused ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-200'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-slate-900 truncate">{r.name}</p>
          <p className="text-sm text-slate-500 truncate">{r.email} · {r.userType}</p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">{r.requestId || 'No request ID'} · via {r.source === 'WEB' ? 'website' : 'app'}</p>
        </div>
        <StatusChip r={r} />
      </div>

      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div><dt className="text-xs font-semibold text-slate-500">Requested</dt><dd className="text-slate-900">{fmt(r.requestedAt, true)}</dd></div>
        <div><dt className="text-xs font-semibold text-slate-500">Cancel window ends</dt><dd className="text-slate-900">{fmt(r.scheduledFor, true)}</dd></div>
        <div><dt className="text-xs font-semibold text-slate-500">Complete by</dt><dd className="text-slate-900">{fmt(r.dueBy)}</dd></div>
      </dl>

      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
        <p><span className="font-semibold text-slate-700">Reason: </span>{REASON_LABEL[r.reason] || 'Not given'}</p>
        {r.feedback && <p className="mt-1 text-slate-600 whitespace-pre-wrap break-words">“{r.feedback}”</p>}
      </div>

      {r.blockers?.length > 0 && (
        <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50 p-3">
          <p className="text-xs font-bold text-rose-700 mb-1">Must be cleared before deletion</p>
          <ul className="list-disc pl-5 text-sm text-rose-800 space-y-0.5">{r.blockers.map(b => <li key={b.type}>{b.message}</li>)}</ul>
        </div>
      )}

      {audit && (
        <div className="mt-3 rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" />Deletion audit (restricted)</p>
          {audit.length === 0 ? <p className="text-sm text-slate-500">No entries yet.</p> : (
            <ol className="space-y-1 text-sm">
              {audit.map((a, i) => (
                <li key={i} className="flex flex-wrap gap-x-2 text-slate-700">
                  <span className="tabular-nums text-slate-500">{fmt(a.at, true)}</span>
                  <span className="font-semibold">{EVENT_LABEL[a.event] || a.event}</span>
                  <span className="text-slate-500">{a.requestId} · {a.actorType.toLowerCase()} · {a.source.toLowerCase()}</span>
                  {a.rejectionReason && <span className="text-slate-600">“{a.rejectionReason}”</span>}
                  {a.error && <span className="text-rose-600">{a.error}</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {rejecting && (
        <div className="mt-3">
          <label className="block text-sm font-medium text-slate-700 mb-1">Reason (emailed to the user) <span className="text-rose-500">*</span></label>
          <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={500}
            placeholder="For example: there's an unresolved payment dispute on a recent booking."
            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none" />
        </div>
      )}

      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={toggleAudit} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100">
          <History className="w-4 h-4" />{audit ? 'Hide audit trail' : 'Audit trail'}
        </button>
        <div className="ml-auto flex gap-2">
          {rejecting ? (
            <>
              <button onClick={() => { setRejecting(false); setReason(''); }} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200">Back</button>
              <button onClick={reject} disabled={!reason.trim() || !!busy} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40">{busy === 'reject' ? 'Rejecting…' : 'Send rejection'}</button>
            </>
          ) : (
            <>
              <button onClick={() => setRejecting(true)} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200">Reject</button>
              <button onClick={approve} disabled={!canApprove || !!busy}
                title={!r.graceOver ? 'Available when the 7-day cancel window ends' : !r.canDelete ? 'Clear the items above first' : ''}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed">
                <Trash2 className="w-4 h-4" />{busy === 'approve' ? 'Deleting…' : 'Approve deletion'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const DeletionRequestsModal = ({ isOpen, onClose, focusUserId, onChanged }) => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => getDeletionRequests()
    .then(res => { setRows(res?.body || []); setError(''); })
    .catch(e => setError(errMsg(e, 'Could not load deletion requests.')));

  useEffect(() => {
    if (!isOpen) return;
    load();
  }, [isOpen]);

  if (!isOpen) return null;

  const sorted = (rows || []).slice().sort((a, b) => (a.id === focusUserId ? -1 : b.id === focusUserId ? 1 : 0));
  const done = (msg) => { setNotice(msg); load(); onChanged?.(); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 z-10 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-100">
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-aeonik">Account deletion requests</h2>
            <p className="mt-1 text-sm text-slate-500">Users can cancel for 7 days; their account is locked meanwhile. Approve after that, within 30 days of the request. Every decision is recorded in the deletion audit.</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><MdClose className="w-6 h-6" /></button>
        </div>
        <div className="p-6 overflow-y-auto space-y-4">
          {notice && <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
          {error && <div className="rounded-xl bg-rose-50 border border-rose-100 px-4 py-3 text-sm text-rose-700">{error}</div>}
          {rows === null && !error && <p className="text-sm text-slate-500">Loading…</p>}
          {rows?.length === 0 && <p className="text-sm text-slate-500">No open deletion requests.</p>}
          {sorted.map(r => <RequestCard key={r.id} r={r} focused={r.id === focusUserId} onDone={done} />)}
        </div>
      </div>
    </div>
  );
};

export default DeletionRequestsModal;
