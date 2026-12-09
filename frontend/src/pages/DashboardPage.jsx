import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  CheckSquare,
  GitCompare,
  Clock
} from 'lucide-react';
import { dashboardApi, lostItemsApi, foundItemsApi } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import ItemCard from '../components/items/ItemCard.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    total_lost: 0,
    total_found: 0,
    potential_matches: 0,
    recovered_items: 0
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [recentReports, setRecentReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([dashboardApi.summary(), lostItemsApi.myReports(), foundItemsApi.myReports()])
      .then(([summary, lostData, foundData]) => {
        setStats(summary.stats || { total_lost: 0, total_found: 0, potential_matches: 0, recovered_items: 0 });
        setRecentActivity(summary.recent_activity || []);
        const combined = [...(lostData.items || []), ...(foundData.items || [])].sort(
          (a, b) => new Date(b.created_at) - new Date(a.created_at)
        );
        setRecentReports(combined.slice(0, 6));
      })
      .catch((err) => {
        setError(err?.response?.data?.error || 'Failed to load dashboard data from backend.');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Welcome & Quick Actions */}
        <div className="bg-[#050b1a] text-white rounded-3xl border border-slate-800 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              Detective Command Center
            </span>
            <h1 className="text-2xl font-bold mt-0.5">Welcome back, {user?.full_name}</h1>
            <p className="text-sm text-slate-300 mt-1">
              Real-time summary of your lost/found reports, potential matches, and recoveries.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/report/lost"
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" /> Report Lost Item
            </Link>
            <Link
              to="/report/found"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4 text-emerald-400" /> Report Found Item
            </Link>
            <Link
              to="/detective"
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> Start AI Investigation
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
        )}

        {/* Real Database Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-500" /> Total Lost Reports
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {loading ? '—' : stats.total_lost}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-emerald-600" /> Total Found Reports
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {loading ? '—' : stats.total_found}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <GitCompare className="w-4 h-4 text-blue-600" /> Potential Matches
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {loading ? '—' : stats.potential_matches}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-teal-600" /> Successfully Recovered
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {loading ? '—' : stats.recovered_items}
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" /> Recent Activity
          </h2>
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-10 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              No reports submitted yet. Create a Lost or Found item report to get started.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivity.map((act) => (
                <Link
                  key={`${act.report_type}-${act.id}`}
                  to={`/items/${act.id}`}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-lg text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 truncate block">{act.item_name}</span>
                    <span className="text-xs text-slate-500">{act.location}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge value={act.report_type} />
                    <StatusBadge value={act.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Reports Grid */}
        {!loading && recentReports.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Your Recent Reports</h2>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {recentReports.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}
