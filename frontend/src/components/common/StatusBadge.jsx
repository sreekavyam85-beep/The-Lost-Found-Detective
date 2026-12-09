const STYLES = {
  LOST: 'bg-rose-100 text-rose-800 border-rose-200',
  FOUND: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  OPEN: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  RUNNING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  INVESTIGATING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  FALLBACK_COMPLETED: 'bg-amber-100 text-amber-800 border-amber-200',
  FALLBACK: 'bg-amber-100 text-amber-800 border-amber-200',
  SUCCESS: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SKIPPED: 'bg-slate-100 text-slate-600 border-slate-200',
  FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  PARTIAL_ERROR: 'bg-amber-100 text-amber-800 border-amber-200',
  MATCHED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'High Potential Match': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Possible Match': 'bg-blue-100 text-blue-800 border-blue-200',
  'Weak Match': 'bg-slate-100 text-slate-700 border-slate-200',
  REPORTED: 'bg-slate-100 text-slate-700 border-slate-200',
  POTENTIAL_MATCH_FOUND: 'bg-blue-100 text-blue-800 border-blue-200',
  VERIFICATION_PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  VERIFICATION_APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  AWAITING_HANDOVER: 'bg-sky-100 text-sky-800 border-sky-200',
  CLOSED: 'bg-slate-200 text-slate-700 border-slate-300',
  CLAIM_IN_PROGRESS: 'bg-amber-100 text-amber-800 border-amber-200',
  CHALLENGE_PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  AI_RECOMMENDED_PASS: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REVIEW_NEEDED: 'bg-amber-100 text-amber-800 border-amber-200',
  HIGH_RISK_REJECT_REC: 'bg-rose-100 text-rose-800 border-rose-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  DISPUTED: 'bg-rose-100 text-rose-800 border-rose-200',
  HANDOVER_SCHEDULED: 'bg-sky-100 text-sky-800 border-sky-200',
  RECOVERED: 'bg-teal-100 text-teal-800 border-teal-200',
  DUPLICATE_MERGED: 'bg-purple-100 text-purple-800 border-purple-200'
};

export default function StatusBadge({ value }) {
  const cls = STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {String(value || '').replace(/_/g, ' ')}
    </span>
  );
}
