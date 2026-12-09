import { CheckCircle2, AlertTriangle, Clock, SkipForward, Cpu } from 'lucide-react';
import StatusBadge from '../common/StatusBadge.jsx';

const AGENT_LABELS = {
  ItemAnalysisAgent: 'Item Analysis Agent',
  VisualFingerprintAgent: 'Visual Fingerprint Analysis',
  DuplicateDetectionAgent: 'Duplicate Detection Agent',
  LocationInvestigationAgent: 'Location Investigation Agent',
  SemanticMatchingAgent: 'Semantic Matching Agent'
};

export default function InvestigationTimeline({ runs = [] }) {
  if (runs.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
        <Cpu className="w-7 h-7 mx-auto mb-2 text-indigo-500 animate-pulse" />
        AI Investigation Orchestrator is initializing...
      </div>
    );
  }

  const latest = runs[0];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-600" />
            AI Investigation Trace
          </h3>
          <p className="text-xs text-slate-500">
            Trigger: {latest.trigger_event} • Started {new Date(latest.started_at).toLocaleString()}
          </p>
        </div>
        <StatusBadge value={latest.status} />
      </div>

      <div className="space-y-3">
        {(latest.logs || []).map((log) => {
          const Icon =
            log.status === 'SUCCESS'
              ? CheckCircle2
              : log.status === 'FAILED'
              ? AlertTriangle
              : log.status === 'FALLBACK'
              ? AlertTriangle
              : log.status === 'SKIPPED'
              ? SkipForward
              : Clock;

          const iconColor =
            log.status === 'SUCCESS'
              ? 'text-emerald-600'
              : log.status === 'FAILED'
              ? 'text-rose-600'
              : log.status === 'FALLBACK'
              ? 'text-amber-600'
              : 'text-slate-400';

          return (
            <div
              key={log.id}
              className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
            >
              <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">
                    {log.step_order}. {AGENT_LABELS[log.agent_name] || log.agent_name}
                  </span>
                  <span className="text-[11px] text-slate-500">{log.duration_ms} ms</span>
                </div>
                <p className="text-xs text-slate-700 mt-1">{log.summary}</p>
                {Array.isArray(log.tool_calls) && log.tool_calls.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {log.tool_calls.map((tc, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono text-slate-600"
                      >
                        {tc.tool || tc.error || 'tool'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
