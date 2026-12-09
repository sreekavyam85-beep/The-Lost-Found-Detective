import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Layers,
  Users,
  FileWarning,
  Truck,
  ArrowRight,
  Ban,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { adminApi, matchesApi } from '../api/endpoints.js';
import StatusBadge from '../components/common/StatusBadge.jsx';

const TABS = [
  { id: 'overview', label: 'Verification & Duplicates' },
  { id: 'users', label: 'User Management' },
  { id: 'reports', label: 'Report Moderation' },
  { id: 'recoveries', label: 'Recovery Monitoring' }
];

export default function ModeratorConsolePage() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, us, rp] = await Promise.all([
        adminApi.overview(),
        adminApi.users(),
        adminApi.reports()
      ]);
      setOverview(ov);
      setUsers(us.users || []);
      setReports(rp.reports || []);
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleResolveCluster = async (clusterId, action) => {
    await matchesApi.resolveDuplicate(clusterId, action);
    loadAll();
  };

  const handleToggleUser = async (u) => {
    await adminApi.updateUser(u.id, { is_active: u.is_active ? 0 : 1 });
    loadAll();
  };

  const handleRoleChange = async (u, role) => {
    await adminApi.updateUser(u.id, { role });
    loadAll();
  };

  const handleModerateReport = async (rep, patch) => {
    await adminApi.moderateReport(rep.id, patch);
    loadAll();
  };

  if (loading) return <div className="max-w-7xl mx-auto py-12 px-4 text-slate-500">Loading admin control center...</div>;
  if (error) return <div className="max-w-4xl mx-auto py-12 px-4 text-rose-700">{error}</div>;

  const {
    stats = {},
    claims = [],
    duplicate_clusters: clusters = [],
    recoveries = [],
    unclaimed_aging: unclaimedAging = []
  } = overview || {};

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="bg-[#050b1a] text-white rounded-3xl border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-violet-400">
            Role-Protected Administration
          </span>
          <h1 className="text-2xl font-bold flex items-center gap-2 mt-0.5">
            <ShieldCheck className="w-6 h-6 text-blue-400" /> Admin &amp; Custodian Dashboard
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Monitor platform metrics, arbitrate ownership claims, manage users, review duplicates, and moderate reports.
          </p>
        </div>
      </div>

      {/* 8 Platform Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Registered Users', val: stats.total_users || 0, cls: 'text-slate-900' },
          { label: 'Lost Reports', val: stats.total_lost_reports || 0, cls: 'text-rose-600' },
          { label: 'Found Reports', val: stats.total_found_reports || 0, cls: 'text-emerald-600' },
          { label: 'Potential Matches', val: stats.potential_matches || 0, cls: 'text-blue-600' },
          { label: 'Completed Recoveries', val: stats.completed_recoveries || 0, cls: 'text-teal-600' },
          { label: 'Pending Verifications', val: stats.pending_verifications || 0, cls: 'text-amber-600' },
          { label: 'Suspicious / Flagged', val: stats.suspicious_count || 0, cls: 'text-rose-700' },
          { label: 'Duplicate Clusters', val: stats.duplicate_count || 0, cls: 'text-purple-600' }
        ].map((m) => (
          <div key={m.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 font-medium">{m.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${m.cls}`}>{m.val}</div>
          </div>
        ))}
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
              tab === t.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Pending &amp; Flagged Ownership Verifications</h2>
            {claims.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
                No pending claims in queue.
              </div>
            ) : (
              <div className="space-y-3">
                {claims.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <StatusBadge value={c.status} />
                        <span className="text-xs text-slate-500">Claimant: {c.claimant_name}</span>
                        {c.ai_verification_score != null && (
                          <span className="text-xs font-bold text-blue-600">
                            Score: {Math.round(c.ai_verification_score)}%
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-slate-900">{c.public_summary || c.raw_title}</div>
                      <div className="text-xs text-slate-500">{c.incident_location_text}</div>
                    </div>
                    <Link
                      to={`/claims/${c.id}`}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      Review Claim <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-purple-600" /> Duplicate Report Clusters (Admin Review)
            </h2>
            {clusters.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
                No active duplicate sightings.
              </div>
            ) : (
              <div className="space-y-3">
                {clusters.map((cl) => (
                  <div
                    key={cl.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <StatusBadge value={cl.status} />
                        <span className="font-semibold text-slate-900">{cl.canonical_title}</span>
                      </div>
                      <div className="text-xs text-slate-600">{cl.reason}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleResolveCluster(cl.id, 'CONFIRM_MERGE')}
                        className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold"
                      >
                        Confirm Merge
                      </button>
                      <button
                        onClick={() => handleResolveCluster(cl.id, 'DISMISS')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                      >
                        Mark Distinct
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" /> Registered Users ({users.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="user">user</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleToggleUser(u)}
                        className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                      >
                        {u.is_active ? <Ban className="w-3.5 h-3.5 text-rose-600" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        {u.is_active ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          {unclaimedAging.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2">
              <h3 className="font-bold text-amber-900 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Unclaimed Found Items (&ge; 14 Days)
              </h3>
              <div className="space-y-2">
                {unclaimedAging.map((u) => (
                  <div key={u.id} className="bg-white p-3 rounded-xl border border-amber-100 flex items-center justify-between text-xs">
                    <span><strong>{u.raw_title}</strong> • {u.custody_location_text || u.incident_location_text}</span>
                    <button
                      onClick={() => handleModerateReport(u, { status: 'CLOSED', moderation_note: 'Closed as unclaimed > 14d' })}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold"
                    >
                      Archive / Close
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 font-bold text-slate-900 flex items-center gap-2">
              <FileWarning className="w-5 h-5 text-rose-600" /> Report Moderation ({reports.length})
            </div>
            <div className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <div key={rep.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <StatusBadge value={rep.report_type} />
                      <StatusBadge value={rep.status} />
                      {Boolean(rep.is_suspicious) && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                          Suspicious
                        </span>
                      )}
                    </div>
                    <Link to={`/items/${rep.id}`} className="font-bold text-slate-900 hover:text-blue-600">
                      {rep.raw_title}
                    </Link>
                    <div className="text-xs text-slate-500">
                      By {rep.reporter_name} ({rep.reporter_email}) • {rep.incident_location_text}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleModerateReport(rep, { is_suspicious: !rep.is_suspicious })}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold"
                    >
                      {rep.is_suspicious ? 'Clear Suspicious' : 'Flag Suspicious'}
                    </button>
                    <button
                      onClick={() =>
                        handleModerateReport(rep, { status: rep.status === 'CLOSED' ? 'OPEN' : 'CLOSED' })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                    >
                      {rep.status === 'CLOSED' ? 'Reopen' : 'Close Report'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'recoveries' && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" /> Recovery Pipeline Monitoring ({recoveries.length})
          </h2>
          {recoveries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No recovery workflows tracked yet.
            </div>
          ) : (
            <div className="space-y-3">
              {recoveries.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={r.recovery_status} />
                      <span className="text-xs font-semibold text-blue-700">
                        {r.classification} ({r.overall_score}%)
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Match ID: <code>{r.match_id.slice(0, 8)}</code> • Updated {new Date(r.updated_at || r.created_at).toLocaleString()}
                    </div>
                  </div>
                  {r.claim_id && (
                    <Link
                      to={`/claims/${r.claim_id}`}
                      className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                    >
                      Inspect Recovery
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
