import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, MapPin, ArrowRight } from 'lucide-react';
import { claimsApi, itemsApi } from '../api/endpoints.js';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function RecoveryTrackingPage() {
  const [claims, setClaims] = useState([]);
  const [hubs, setHubs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([claimsApi.mine(), itemsApi.safeHubs()])
      .then(([cl, hb]) => {
        const recoveryRelevant = (cl.claims || []).filter((c) =>
          ['APPROVED', 'HANDOVER_SCHEDULED', 'RECOVERED'].includes(c.status)
        );
        setClaims(recoveryRelevant);
        setHubs(hb.hubs || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-blue-600" /> Recovery Tracking
          </h1>
          <p className="text-sm text-slate-600">
            Coordinate safe-hub meetups, anonymized relay messages, and 6-digit OTP handover confirmations.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Active &amp; Completed Handovers</h2>
          {loading ? (
            <div className="p-6 text-slate-500">Loading recovery workflows...</div>
          ) : claims.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No approved handovers yet. Once ownership is human-confirmed, safe-hub scheduling appears here.
            </div>
          ) : (
            <div className="space-y-3">
              {claims.map((cl) => (
                <div
                  key={cl.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge value={cl.status} />
                      <span className="text-xs text-slate-500 font-semibold">{cl.role_in_claim}</span>
                    </div>
                    <div className="font-bold text-slate-900">{cl.item_title}</div>
                  </div>
                  <Link
                    to={`/claims/${cl.id}`}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    Manage Handover <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600" /> Verified Safe Exchange Hubs
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {hubs.map((h) => (
              <div key={h.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
                <div className="font-bold text-sm text-slate-900">{h.name}</div>
                <div className="text-xs text-slate-600">{h.address}</div>
                <div className="text-xs text-blue-600 font-medium">
                  {h.zone} • Hours: {h.hours}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
