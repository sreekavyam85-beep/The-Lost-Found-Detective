import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Search,
  Upload,
  MapPin,
  Calendar,
  CheckCircle2,
  Eye,
  Brain,
  Clock,
  Tag,
  AlertTriangle,
  Cpu,
  X,
  ArrowRight
} from 'lucide-react';
import { detectiveApi } from '../api/endpoints.js';
import { resolveUploadUrl } from '../api/axiosClient.js';
import StatusBadge from '../components/common/StatusBadge.jsx';
import VoiceInputButton from '../components/common/VoiceInputButton.jsx';

export default function AIDetectivePage() {
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState('ALL');
  const [locationInput, setLocationInput] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [photo, setPhoto] = useState(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleInvestigate = async (e) => {
    e.preventDefault();
    setError('');
    if (!query.trim() && !locationInput.trim() && !photo) {
      setError('Enter a natural-language description, location clue, or reference photo to investigate.');
      return;
    }

    setRunning(true);
    try {
      const fd = new FormData();
      fd.append('query', query.trim());
      fd.append('search_type', searchType);
      if (locationInput.trim()) fd.append('location', locationInput.trim());
      if (dateFrom) fd.append('date_from', dateFrom);
      if (dateTo) fd.append('date_to', dateTo);
      if (photo) fd.append('image', photo);

      const data = await detectiveApi.investigate(fd);
      setResult(data);
    } catch (err) {
      setError(err?.response?.data?.error || 'Investigation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="bg-[#050b1a] text-white rounded-3xl border border-slate-800 p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-400">
              <Sparkles className="w-4 h-4 text-violet-400" /> Multi-Agent Investigation Engine
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">AI Detective</h1>
            <p className="text-sm text-slate-300 mt-1">
              Enter a natural-language clue (in any language) and/or photo—agents extract traits, inspect locations, and rank real database records.
            </p>
          </div>
          <Link
            to="/report/lost"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs sm:text-sm font-semibold text-white"
          >
            Submit Tracked Report →
          </Link>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{error}</div>
        )}

        <form onSubmit={handleInvestigate} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Natural Language Description
              </label>
              <VoiceInputButton
                onTranscript={(text) => setQuery((prev) => (prev ? `${prev} ${text}` : text))}
              />
            </div>
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
              <textarea
                rows={2}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='e.g., "I lost my black backpack somewhere between the library and cafeteria yesterday afternoon. It has a red keychain."'
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Search Pool</label>
              <select
                value={searchType}
                onChange={(e) => setSearchType(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm"
              >
                <option value="ALL">All Lost &amp; Found</option>
                <option value="FOUND">Found Reports Only</option>
                <option value="LOST">Lost Reports Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-blue-400" /> Possible Locations
              </label>
              <input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="e.g., Library, Cafeteria"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-blue-400" /> From Date
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-violet-400" /> To Date
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              <label className="cursor-pointer px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-400" />
                {photo ? 'Change Photo' : 'Attach Reference Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                />
              </label>
              {photo && (
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <img
                    src={URL.createObjectURL(photo)}
                    alt="Preview"
                    className="w-9 h-9 rounded-lg object-cover border border-slate-700"
                  />
                  <span className="truncate max-w-[140px]">{photo.name}</span>
                  <button type="button" onClick={() => setPhoto(null)} className="text-slate-400 hover:text-rose-400">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={running}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              {running ? 'Running Agents...' : 'Investigate Database'}
            </button>
          </div>
        </form>
      </div>

      {/* Real Investigation Output */}
      {result && (
        <div className="space-y-6">
          {result.mode !== 'AI_POWERED' && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
              <div>
                <strong>Deterministic Fallback Mode Active:</strong> No AI provider API key is configured in{' '}
                <code>backend/.env</code>. Results below are computed strictly using deterministic perceptual hashing (dHash),
                pixel colors, keyword overlap, and geo/time scoring over real SQLite records—no LLM inference was simulated.
              </div>
            </div>
          )}

          {/* Extracted Clues + Agent Execution Trace */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Brain className="w-4 h-4 text-blue-600" /> Extracted Investigation Clues
              </h2>
              <div className="text-xs space-y-2 text-slate-700">
                <div><strong>Category:</strong> {result.extracted_query?.category || 'Any'}</div>
                <div><strong>Colors:</strong> {(result.extracted_query?.colors || []).join(', ') || 'Unspecified'}</div>
                <div><strong>Possible Locations:</strong> {(result.extracted_query?.possible_locations || []).join(', ') || 'All zones'}</div>
                <div><strong>Keywords:</strong> {(result.extracted_query?.keywords || []).join(', ') || 'None'}</div>
                {result.visual_fingerprint && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-semibold text-blue-700">Uploaded Photo Fingerprint</div>
                    <div>dHash: <code>{result.visual_fingerprint.dhash}</code></div>
                    <div>Dominant Pixel Tone: {result.visual_fingerprint.dominant_color}</div>
                    {result.visual_fingerprint.vision_traits?.visual_description && (
                      <div>Vision AI: {result.visual_fingerprint.vision_traits.visual_description}</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Cpu className="w-4 h-4 text-violet-600" /> Agent Execution History ({result.total_records_scanned} records scanned)
              </h2>
              <div className="space-y-2">
                {(result.agent_trace || []).map((step, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{step.agent_name}</span>
                        <StatusBadge value={step.status} />
                      </div>
                      <div className="text-slate-500">{step.task}</div>
                      <div className="text-slate-700">{step.summary}</div>
                    </div>
                    <span className="text-slate-400 shrink-0">{step.duration_ms} ms</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Ranked Real Database Matches */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Ranked Potential Matches ({result.matches.length})
            </h2>
            {result.matches.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                No matching records found in the database for your clues yet. Submit a Lost or Found report so continuous matching alerts you when a match arrives.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-5">
                {result.matches.map((m) => (
                  <div key={m.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex gap-3">
                        {m.image_url && (
                          <img
                            src={resolveUploadUrl(m.image_url)}
                            alt={m.title}
                            className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <StatusBadge value={m.report_type} />
                            <StatusBadge value={m.classification} />
                          </div>
                          <h3 className="font-bold text-slate-900">{m.title}</h3>
                          <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{m.public_summary}</p>
                          <p className="text-xs text-slate-500 mt-1">
                            {m.location}{m.custody_location ? ` • Held at: ${m.custody_location}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-sm font-extrabold shrink-0">
                        {m.overall_score}%
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 text-xs">
                      {[
                        { icon: Eye, label: 'Image', val: m.signals.image },
                        { icon: Brain, label: 'Desc', val: m.signals.description },
                        { icon: Tag, label: 'Traits', val: m.signals.characteristics },
                        { icon: MapPin, label: 'Geo', val: m.signals.location },
                        { icon: Clock, label: 'Time', val: m.signals.time }
                      ].map((sig) => {
                        const Icon = sig.icon;
                        return (
                          <div key={sig.label} className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
                            <Icon className="w-3.5 h-3.5 mx-auto text-blue-600 mb-0.5" />
                            <div className="text-[10px] text-slate-500">{sig.label}</div>
                            <div className="font-bold text-slate-900">{sig.val}%</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
                      {m.reasons.map((r, i) => (
                        <div key={i} className="flex items-center gap-1.5 text-slate-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> {r}
                        </div>
                      ))}
                      <div className="text-[11px] text-slate-400 pt-1">{m.disclaimer}</div>
                    </div>

                    <Link
                      to={`/items/${m.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Inspect Full Dossier &amp; Verify Ownership <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
