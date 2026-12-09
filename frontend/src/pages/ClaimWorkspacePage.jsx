import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  AlertTriangle,
  MessageSquare,
  CalendarCheck,
  KeyRound,
  Send
} from 'lucide-react';
import { claimsApi } from '../api/endpoints.js';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function ClaimWorkspacePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [statement, setStatement] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [relayText, setRelayText] = useState('');
  const [hubId, setHubId] = useState('');
  const [scheduledTime, setScheduledTime] = useState(() =>
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [issuedOtp, setIssuedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const loadClaim = useCallback(async () => {
    try {
      const res = await claimsApi.getById(id);
      setData(res);
      if (res.recommended_hubs?.length > 0 && !hubId) {
        setHubId(res.recommended_hubs[0].id);
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load claim.');
    } finally {
      setLoading(false);
    }
  }, [id, hubId]);

  useEffect(() => {
    loadClaim();
  }, [loadClaim]);

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      const formatted = (data.challenges || []).map((ch) => ({
        challengeId: ch.id,
        questionOrder: ch.question_order,
        answer: answers[ch.id] || ''
      }));
      fd.append('answers', JSON.stringify(formatted));
      if (statement) fd.append('claimant_statement', statement);
      if (proofFile) fd.append('proof', proofFile);

      const res = await claimsApi.verify(id, fd);
      setBanner(res.message);
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'Verification submission failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (decision) => {
    setBusy(true);
    setError('');
    try {
      const res = await claimsApi.decide(id, { decision, notes: decisionNotes });
      setBanner(res.message);
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not record decision.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendRelay = async (e) => {
    e.preventDefault();
    if (!relayText.trim()) return;
    setBusy(true);
    try {
      await claimsApi.postMessage(id, relayText);
      setRelayText('');
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to send message.');
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleHandover = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await claimsApi.scheduleHandover(id, {
        hub_id: hubId,
        scheduled_time: scheduledTime.replace('T', ' ')
      });
      if (res.otpCode) {
        setIssuedOtp(res.otpCode);
      }
      setBanner('Safe handover scheduled!');
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not schedule handover.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await claimsApi.confirmHandover(id, otpInput);
      setBanner(res.message);
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'OTP confirmation failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="max-w-5xl mx-auto py-12 px-4 text-slate-500">Loading claim workspace...</div>;
  if (!data?.claim) return <div className="max-w-3xl mx-auto py-12 px-4 text-rose-700">{error || 'Not found'}</div>;

  const { claim, found_item: foundItem, challenges, messages, handover, recovery, recommended_hubs: hubs } = data;
  const isClaimant = claim.viewer_role === 'CLAIMANT';
  const isReviewer = claim.viewer_role === 'REVIEWER';

  const handleCloseRecovery = async () => {
    setBusy(true);
    try {
      const res = await claimsApi.updateRecoveryStatus(id, { recovery_status: 'CLOSED', note: 'Closed after recovery' });
      setBanner(res.message);
      await loadClaim();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not update recovery status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase text-blue-600">Role: {claim.viewer_role}</span>
            <StatusBadge value={claim.status} />
            {recovery && <StatusBadge value={recovery.recovery_status} />}
            <span className="text-xs text-slate-500">
              Attempts: {claim.verification_attempts || 0}/{claim.max_attempts || 3}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">Ownership Verification &amp; Recovery Workspace</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Item: <strong>{foundItem.title}</strong> • {foundItem.incident_location_text}
          </p>
        </div>
        {claim.ai_verification_score != null && (
          <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-2xl font-extrabold text-indigo-600">{Math.round(claim.ai_verification_score)}%</div>
            <div className="text-[11px] font-semibold text-slate-500">AI Advisory Score</div>
          </div>
        )}
      </div>

      {error && <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}
      {banner && <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{banner}</div>}

      {/* Step 1: Claimant Verification Quiz */}
      {isClaimant && ['CHALLENGE_PENDING', 'REVIEW_NEEDED'].includes(claim.status) && (claim.verification_attempts || 0) < (claim.max_attempts || 3) && (
        <form onSubmit={handleSubmitQuiz} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600" /> Ownership Challenge Questions
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Answer carefully. AI evaluates your responses for the human finder/custodian—your contact details remain private.
            </p>
          </div>

          {challenges.map((ch) => (
            <div key={ch.id} className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-800">
                {ch.question_order}. {ch.question_text}
              </label>
              <input
                type="text"
                required
                value={answers[ch.id] || ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [ch.id]: e.target.value }))}
                placeholder="Type your specific answer..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          ))}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Additional Proof / Context (Optional)</label>
            <textarea
              rows={2}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Explain where/how it went missing or serial details..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Upload Receipt or Prior Photo (Optional)</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              className="text-sm text-slate-600"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm"
          >
            {busy ? 'Evaluating Answers...' : 'Submit Verification Answers'}
          </button>
        </form>
      )}

      {/* Step 2: Advisory Report & Mandatory Human Confirmation Gate */}
      {claim.ai_recommendation && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">AI Verification Assessment (Advisory Only)</h2>
            <StatusBadge value={claim.ai_recommendation.advisory_status} />
          </div>
          <p className="text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            {claim.ai_recommendation.rationale}
          </p>

          <div className="space-y-2.5">
            {challenges.map((ch) => (
              <div key={ch.id} className="p-3.5 rounded-xl border border-slate-200 text-sm space-y-1">
                <div className="font-semibold text-slate-900">
                  Q{ch.question_order}: {ch.question_text}
                </div>
                <div className="text-slate-700">
                  <strong>Claimant Answer:</strong> {ch.claimant_answer || '—'}
                </div>
                {isReviewer && (
                  <div className="text-xs text-slate-500 pt-1 border-t border-slate-100 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>Private Criteria:</strong> {ch.expected_criteria}
                    </span>
                    {ch.ai_match_score != null && (
                      <span className="font-bold text-indigo-700">
                        Match: {Math.round(ch.ai_match_score)}% ({ch.ai_grading_note})
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {isReviewer &&
            ['AI_RECOMMENDED_PASS', 'REVIEW_NEEDED', 'HIGH_RISK_REJECT_REC', 'DISPUTED'].includes(claim.status) && (
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Human Confirmation Required: AI cannot grant ownership. Please confirm or reject this claim.
                </div>
                <input
                  type="text"
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Optional review notes..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => handleDecision('APPROVE')}
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-4 h-4" /> Confirm Ownership &amp; Approve Handover
                  </button>
                  <button
                    onClick={() => handleDecision('REJECT')}
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" /> Reject Claim
                  </button>
                  <button
                    onClick={() => handleDecision('DISPUTE')}
                    disabled={busy}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                  >
                    Escalate to Moderator
                  </button>
                </div>
              </div>
            )}
        </div>
      )}

      {/* Step 3: Safe Hub Handover & 6-Digit OTP Verification */}
      {['APPROVED', 'HANDOVER_SCHEDULED', 'RECOVERED'].includes(claim.status) && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-sky-600" /> Safe Handover Logistics
            </h3>

            {handover && (
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sm space-y-1">
                <div className="font-bold text-sky-900">{handover.hub_name}</div>
                <div className="text-xs text-sky-800">{handover.hub_address}</div>
                <div className="text-xs font-semibold text-sky-900">Time: {handover.scheduled_time}</div>
                <div className="pt-1">
                  <StatusBadge value={handover.status} />
                </div>
              </div>
            )}

            {issuedOtp && (
              <div className="p-4 rounded-xl bg-emerald-900 text-white text-center space-y-1">
                <div className="text-xs uppercase tracking-wider text-emerald-300">Your 6-Digit Handover OTP</div>
                <div className="text-3xl font-mono font-extrabold tracking-widest">{issuedOtp}</div>
                <div className="text-xs text-emerald-200">Show this code to the finder/custodian upon physical pickup.</div>
              </div>
            )}

            {claim.status !== 'RECOVERED' && (
              <form onSubmit={handleScheduleHandover} className="space-y-3 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700">
                  {handover ? 'Reschedule / Generate New OTP' : 'Select Recommended Safe Hub'}
                </label>
                <select
                  value={hubId}
                  onChange={(e) => setHubId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.distanceKm != null ? `${h.distanceKm} km` : h.zone})
                    </option>
                  ))}
                </select>
                <input
                  type="datetime-local"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold"
                >
                  {handover ? 'Reschedule Safe Handover' : 'Schedule Handover & Issue OTP'}
                </button>
              </form>
            )}

            {isReviewer && claim.status === 'HANDOVER_SCHEDULED' && (
              <form onSubmit={handleConfirmOtp} className="space-y-2.5 pt-3 border-t border-slate-200">
                <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-emerald-600" /> Verify Claimant&apos;s 6-Digit OTP to Complete Recovery
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="123456"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                  >
                    Verify &amp; Close
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Masked Relay Chat */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-1">
                <MessageSquare className="w-5 h-5 text-indigo-600" /> Anonymized Relay Chat
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Identities stay masked and phone numbers/emails are automatically scrubbed.
              </p>
              <div className="h-52 overflow-y-auto space-y-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                {messages.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center pt-16">No messages yet. Coordinate meetup time here.</div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="bg-white rounded-lg p-2.5 border border-slate-200 text-xs">
                      <span className="font-bold text-indigo-700">{m.sender_alias}:</span>{' '}
                      <span className="text-slate-800">{m.message_body}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {claim.status !== 'RECOVERED' && (
              <form onSubmit={handleSendRelay} className="flex gap-2">
                <input
                  type="text"
                  value={relayText}
                  onChange={(e) => setRelayText(e.target.value)}
                  placeholder="Write a privacy-safe message..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-1"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Recovery History Trail */}
      {recovery?.history?.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">Recovery Status History</h3>
            {isReviewer && recovery.recovery_status === 'RECOVERED' && (
              <button
                onClick={handleCloseRecovery}
                disabled={busy}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Mark Case Closed
              </button>
            )}
          </div>
          <div className="space-y-2">
            {recovery.history.map((h, i) => (
              <div key={i} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="flex items-center gap-2">
                  <StatusBadge value={h.status} />
                  <span className="text-slate-700">{h.note}</span>
                </div>
                <span className="text-slate-400">{new Date(h.at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
