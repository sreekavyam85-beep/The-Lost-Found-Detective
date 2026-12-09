import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitCompare } from 'lucide-react';
import { itemsApi, matchesApi, claimsApi } from '../api/endpoints.js';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import MatchBreakdownCard from '../components/investigation/MatchBreakdownCard.jsx';

export default function MatchesPage() {
  const navigate = useNavigate();
  const [grouped, setGrouped] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  const loadMatches = async () => {
    setLoading(true);
    try {
      const { items = [] } = await itemsApi.listMine();
      const results = await Promise.all(
        items.map(async (it) => {
          const m = await matchesApi.forItem(it.id);
          return { item: it, matches: m.matches || [] };
        })
      );
      setGrouped(results.filter((g) => g.matches.length > 0));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  const handleClaim = async (foundItemId, matchId) => {
    setClaiming(true);
    try {
      const res = await claimsApi.create({ found_item_id: foundItemId, match_id: matchId });
      navigate(`/claims/${res.claimId}`);
    } finally {
      setClaiming(false);
    }
  };

  const handleDismiss = async (matchId) => {
    await matchesApi.dismiss(matchId);
    loadMatches();
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <GitCompare className="w-6 h-6 text-blue-600" /> Potential Matches
          </h1>
          <p className="text-sm text-slate-600">
            Explainable 4-signal matches discovered by the Semantic, Visual, Location, and Temporal agents.
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-slate-500">Scanning matches across your reports...</div>
        ) : grouped.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No active matches found yet. New Lost &amp; Found reports trigger matching automatically.
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(({ item, matches }) => (
              <div key={item.id} className="space-y-3">
                <h2 className="font-bold text-slate-900 text-base">
                  For your {item.report_type} report: <span className="text-blue-700">{item.title}</span>
                </h2>
                <div className="space-y-4">
                  {matches.map((m) => (
                    <MatchBreakdownCard
                      key={m.id}
                      match={m}
                      myReportType={item.report_type}
                      onClaim={handleClaim}
                      onDismiss={handleDismiss}
                      claiming={claiming}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
