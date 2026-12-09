import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  MapPin,
  Clock,
  Lock,
  Eye,
  Layers,
  ShieldCheck,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { itemsApi, matchesApi, claimsApi } from '../api/endpoints.js';
import { resolveUploadUrl } from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import InvestigationTimeline from '../components/investigation/InvestigationTimeline.jsx';
import MatchBreakdownCard from '../components/investigation/MatchBreakdownCard.jsx';

export default function ItemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { liveEvents } = useNotifications();

  const [data, setData] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const detail = await itemsApi.getById(id);
      setData(detail);
      if (detail.item?.is_owner || user?.role === 'moderator' || user?.role === 'admin') {
        const m = await matchesApi.forItem(id);
        setMatches(m.matches || []);
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load item dossier.');
    } finally {
      setLoading(false);
    }
  }, [id, user?.role]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Poll while background investigation is running
  useEffect(() => {
    const status = data?.item?.ai_status;
    if (status !== 'PENDING' && status !== 'RUNNING') return undefined;
    const timer = setInterval(loadAll, 2500);
    return () => clearInterval(timer);
  }, [data?.item?.ai_status, loadAll]);

  // Refresh immediately when SSE emits an investigation event for this item
  useEffect(() => {
    const latest = liveEvents[0];
    if (latest?.payload?.itemId === id) {
      loadAll();
    }
  }, [liveEvents, id, loadAll]);

  const handleReinvestigate = async () => {
    await itemsApi.reinvestigate(id);
    loadAll();
  };

  const handleClaim = async (foundItemId, matchId = null) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setClaiming(true);
    setError('');
    try {
      const res = await claimsApi.create({ found_item_id: foundItemId, match_id: matchId });
      navigate(`/claims/${res.claimId}`);
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not initiate verification claim.');
    } finally {
      setClaiming(false);
    }
  };

  const handleDismissMatch = async (matchId) => {
    await matchesApi.dismiss(matchId);
    setMatches((prev) => prev.filter((m) => m.id !== matchId));
  };

  const handleResolveDuplicate = async (clusterId, action) => {
    await matchesApi.resolveDuplicate(clusterId, action);
    loadAll();
  };

  if (loading) {
    return <div className="max-w-6xl mx-auto py-12 px-4 text-slate-500">Loading investigation dossier...</div>;
  }

  if (!data?.item) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4">
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800">{error || 'Item not found.'}</div>
      </div>
    );
  }

  const { item, private_facts: privateFacts, investigation_runs: runs, duplicates } = data;
  const isOwnerOrMod = item.is_owner || user?.role === 'moderator' || user?.role === 'admin';
  const visionTraits = item.images?.[0]?.vision_traits;

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}

      {/* Header Dossier */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {item.images?.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {item.images.map((img, idx) => (
                <img
                  key={img.id}
                  src={resolveUploadUrl(img.public_url)}
                  alt={item.title}
                  className={`rounded-xl object-cover border border-slate-200 ${
                    idx === 0 ? 'col-span-2 h-64 w-full' : 'h-28 w-full'
                  }`}
                />
              ))}
            </div>
          ) : (
            <div className="h-64 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 text-sm">
              No photo uploaded
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={item.report_type} />
              <StatusBadge value={item.status} />
              <StatusBadge value={item.ai_status} />
            </div>
            {isOwnerOrMod && (
              <button
                onClick={handleReinvestigate}
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${item.ai_status === 'RUNNING' ? 'animate-spin' : ''}`} />
                Re-Run AI Agents
              </button>
            )}
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">{item.title}</h1>
            <p className="text-slate-700 mt-2 text-sm leading-relaxed">{item.public_summary}</p>
          </div>

          {/* Structured AI Attributes */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
            <div>
              <span className="text-slate-500 block">Category</span>
              <span className="font-semibold text-slate-900">{item.category || 'Pending'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Brand / Model</span>
              <span className="font-semibold text-slate-900">
                {[item.brand, item.model].filter(Boolean).join(' ') || 'Unknown'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Colors / Material</span>
              <span className="font-semibold text-slate-900">
                {[...(item.primary_colors || []), item.material].filter(Boolean).join(', ') || 'Unknown'}
              </span>
            </div>
          </div>

          <div className="space-y-2 text-sm text-slate-600">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <div>
                  <strong>Incident Area:</strong> {item.incident_location_text}{' '}
                  {item.incident_zone ? `(${item.incident_zone})` : ''}
                </div>
                {item.possible_locations?.length > 0 && (
                  <div className="text-xs text-slate-500 mt-0.5">
                    Possible locations: {item.possible_locations.join(' • ')}
                  </div>
                )}
                {item.custody_location_text && (
                  <div className="text-emerald-700">
                    <strong>Current Custody:</strong> {item.custody_location_text}
                  </div>
                )}
                {item.movement_clues?.length > 0 && (
                  <div className="text-xs text-slate-500 mt-0.5">
                    Route clues: {item.movement_clues.join(' • ')}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Reported timeframe: {new Date(item.event_time_start).toLocaleString()}</span>
            </div>
          </div>

          {/* Non-owner viewing a FOUND item can initiate blind verification claim */}
          {!item.is_owner && item.report_type === 'FOUND' && item.status !== 'RECOVERED' && (
            <div className="pt-2">
              <button
                onClick={() => handleClaim(item.id)}
                disabled={claiming}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm flex items-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                {claiming ? 'Preparing Verification Quiz...' : 'This Is Mine — Start Ownership Verification'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Duplicate Alerts */}
      {isOwnerOrMod && duplicates?.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-purple-900 flex items-center gap-2">
            <Layers className="w-5 h-5" /> Duplicate Detection Agent Alert
          </h3>
          {duplicates.map((d) => (
            <div key={`${d.cluster_id}-${d.item_id}`} className="bg-white rounded-xl p-3.5 border border-purple-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm">
                <div className="font-semibold text-slate-900">
                  {d.raw_title} ({Math.round(d.similarity_score * 100)}% similarity)
                </div>
                <div className="text-xs text-slate-600">{d.reason}</div>
              </div>
              {d.status === 'SUSPECTED' && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleResolveDuplicate(d.cluster_id, 'CONFIRM_MERGE')}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold"
                  >
                    Confirm Same Item
                  </button>
                  <button
                    onClick={() => handleResolveDuplicate(d.cluster_id, 'DISMISS')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                  >
                    Distinct Item
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Owner-Only Private Vault & Missing Gaps */}
      {isOwnerOrMod && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" /> Blind Ownership Vault (Hidden from Public)
            </h3>
            {privateFacts?.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {privateFacts.map((f) => (
                  <li key={f.id} className="p-2.5 rounded-lg bg-slate-800 border border-slate-700">
                    <span className="text-emerald-300 font-semibold">{f.question_hint}:</span> {f.secret_value}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No private facts stored yet.</p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-600" /> Visual Fingerprint &amp; Smart Handling
            </h3>
            {visionTraits ? (
              <div className="text-xs text-slate-700 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Mode:</span>
                  <StatusBadge value={visionTraits.analysis_mode === 'VISION_AI' ? 'COMPLETED' : 'FALLBACK'} />
                  {visionTraits.dhash && <span className="font-mono text-[11px] text-slate-500">dHash: {visionTraits.dhash}</span>}
                </div>
                <p>{visionTraits.visual_description || visionTraits.visual_summary}</p>
                {visionTraits.dominant_colors?.length > 0 && (
                  <p><strong>Dominant Colours:</strong> {visionTraits.dominant_colors.join(', ')}</p>
                )}
                {visionTraits.shape_structure && (
                  <p><strong>Structure:</strong> {visionTraits.shape_structure}</p>
                )}
                {visionTraits.features?.length > 0 && (
                  <p><strong>Features:</strong> {visionTraits.features.join(', ')}</p>
                )}
                {(visionTraits.scratches?.length > 0 || visionTraits.wear_and_damage?.length > 0) && (
                  <p>
                    <strong>Scratches / Wear:</strong>{' '}
                    {(visionTraits.scratches || visionTraits.wear_and_damage).join(', ')}
                  </p>
                )}
                {visionTraits.logos?.length > 0 && (
                  <p><strong>Logos / OCR:</strong> {visionTraits.logos.join(', ')}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No visual fingerprint traits extracted yet.</p>
            )}
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900">
              <strong>Smart Handling Recommendation:</strong>{' '}
              {item.report_type === 'FOUND'
                ? item.category === 'documents_id' || item.category === 'wallet_bag'
                  ? 'Keep sensitive cards/IDs private; turn in at the nearest Security Desk or Verified Safe Hub and do not post full card numbers.'
                  : item.category === 'electronics'
                  ? 'Keep the device powered safely and avoid unlocking or resetting it so the owner can verify lockscreen/serial clues.'
                  : 'Store safely and verify ownership via blind questions before arranging a public safe-hub handover.'
                : 'Enable notifications and keep private clues ready (serial suffixes, hidden marks, contents) to pass ownership verification.'}
            </div>
            {item.missing_info?.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-xs font-semibold text-amber-700 flex items-center gap-1 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Helpful Details Missing
                </span>
                <ul className="list-disc list-inside text-xs text-slate-600 space-y-0.5">
                  {item.missing_info.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explainable Matches */}
      {isOwnerOrMod && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" /> Explainable AI Matches ({matches.length})
          </h2>
          {matches.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No strong matches yet. The Semantic Matching Agent will automatically re-check whenever new reports arrive.
            </div>
          ) : (
            <div className="space-y-4">
              {matches.map((m) => (
                <MatchBreakdownCard
                  key={m.id}
                  match={m}
                  myReportType={item.report_type}
                  onClaim={handleClaim}
                  onDismiss={handleDismissMatch}
                  claiming={claiming}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Live Multi-Agent Investigation Trace */}
      {isOwnerOrMod && <InvestigationTimeline runs={runs} />}
    </div>
  );
}
