import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { claimsApi } from '../api/endpoints.js';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function VerificationHubPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    claimsApi
      .mine()
      .then((d) => setClaims(d.claims || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-blue-600" /> Ownership Verification
          </h1>
          <p className="text-sm text-slate-600">
            Answer blind verification quizzes or review incoming claims with AI advisory scoring and mandatory human confirmation.
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-slate-500">Loading verification claims...</div>
        ) : claims.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 space-y-2">
            <p>No active ownership verification claims yet.</p>
            <Link to="/explore" className="text-blue-600 font-semibold hover:underline">
              Browse Found Items or check Potential Matches →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {claims.map((cl) => (
              <div
                key={cl.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold">
                      {cl.role_in_claim}
                    </span>
                    <StatusBadge value={cl.status} />
                    {cl.ai_verification_score != null && (
                      <span className="text-xs font-bold text-blue-700">
                        AI Advisory: {Math.round(cl.ai_verification_score)}%
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900">{cl.item_title}</div>
                  <div className="text-xs text-slate-500">{cl.incident_location_text}</div>
                </div>

                <Link
                  to={`/claims/${cl.id}`}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  Open Verification <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
