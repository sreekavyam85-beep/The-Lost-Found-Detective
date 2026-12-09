import { Link } from 'react-router-dom';
import {
  Eye,
  Brain,
  MapPin,
  Clock,
  Tag,
  ShieldCheck,
  XCircle,
  AlertCircle,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { resolveUploadUrl } from '../../api/axiosClient.js';
import StatusBadge from '../common/StatusBadge.jsx';

function SignalBar({ icon: Icon, label, score }) {
  const val = Math.round(Number(score || 0));
  const color = val >= 75 ? 'bg-emerald-500' : val >= 50 ? 'bg-blue-500' : 'bg-amber-500';
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="flex items-center gap-1 text-slate-600 font-medium">
          <Icon className="w-3.5 h-3.5" /> {label}
        </span>
        <span className="font-bold text-slate-800">{val}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${val}%` }} />
      </div>
    </div>
  );
}

export default function MatchBreakdownCard({ match, myReportType, onClaim, onDismiss, claiming }) {
  const cand = match.candidate_item;
  if (!cand) return null;

  const thumb = cand.images?.[0]?.public_url ? resolveUploadUrl(cand.images[0].public_url) : null;
  const exp = match.explanation || {};

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex gap-4">
          {thumb ? (
            <img
              src={thumb}
              alt={cand.title}
              className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400 shrink-0">
              No Photo
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <StatusBadge value={cand.report_type} />
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-600 text-white">
                {match.overall_score}% Similarity
              </span>
              {match.classification && <StatusBadge value={match.classification} />}
              {match.existing_claim && <StatusBadge value={match.existing_claim.status} />}
            </div>
            <h4 className="font-bold text-slate-900">{cand.title}</h4>
            <p className="text-sm text-slate-600 mt-0.5">{cand.public_summary}</p>
            <p className="text-xs text-slate-500 mt-1">
              Incident: {cand.incident_location_text}
              {cand.custody_location_text ? ` • Custody: ${cand.custody_location_text}` : ''}
            </p>
          </div>
        </div>

        <div className="flex sm:flex-col gap-2 shrink-0">
          {myReportType === 'LOST' && !match.existing_claim && (
            <button
              onClick={() => onClaim(cand.id, match.id)}
              disabled={claiming}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" /> {claiming ? 'Preparing Quiz...' : 'Verify & Claim'}
            </button>
          )}
          {match.existing_claim && (
            <Link
              to={`/claims/${match.existing_claim.id}`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              Open Claim <ArrowRight className="w-4 h-4" />
            </Link>
          )}
          <button
            onClick={() => onDismiss(match.id)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium flex items-center justify-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" /> Not Mine
          </button>
        </div>
      </div>

      {/* 5-Signal Explainable Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
        <SignalBar icon={Eye} label="Image" score={match.visual_score} />
        <SignalBar icon={Brain} label="Description" score={match.semantic_score} />
        <SignalBar icon={Tag} label="Traits" score={match.characteristics_score} />
        <SignalBar icon={MapPin} label="Location" score={match.location_score} />
        <SignalBar icon={Clock} label="Date/Time" score={match.temporal_score} />
      </div>

      {/* Detective Rationale & Caveats */}
      <div className="bg-slate-50 rounded-xl p-3.5 space-y-2 text-xs">
        {exp.confidence_summary && <p className="font-medium text-slate-800">{exp.confidence_summary}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          {Array.isArray(exp.matched_traits) && exp.matched_traits.length > 0 && (
            <div>
              <span className="font-semibold text-emerald-700 flex items-center gap-1 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Supporting Evidence
              </span>
              <ul className="space-y-0.5 text-slate-600 list-disc list-inside">
                {exp.matched_traits.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {Array.isArray(exp.caveats) && exp.caveats.length > 0 && (
            <div>
              <span className="font-semibold text-amber-700 flex items-center gap-1 mb-1">
                <AlertCircle className="w-3.5 h-3.5" /> Notes &amp; Disclaimers
              </span>
              <ul className="space-y-0.5 text-slate-600 list-disc list-inside">
                {exp.caveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
