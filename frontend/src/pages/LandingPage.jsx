import { Link } from 'react-router-dom';
import {
  Eye,
  Sparkles,
  MapPin,
  ShieldCheck,
  BellRing,
  Lock,
  ArrowRight,
  Cpu,
  CheckCircle2,
  ScanSearch,
  BarChart3
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report Your Item',
    desc: 'Submit a lost or found report with photos, approximate route, timeframe, and private ownership clues.'
  },
  {
    step: '02',
    title: 'AI Investigates',
    desc: 'Specialized agents extract visual fingerprints, scrub PII, trace location corridors, and check duplicates.'
  },
  {
    step: '03',
    title: 'Potential Matches Found',
    desc: 'Four-signal explainable matching scores visual, semantic, location, and temporal evidence automatically.'
  },
  {
    step: '04',
    title: 'Verify and Recover',
    desc: 'Blind verification challenges, human confirmation, and a 6-digit safe-hub OTP complete the return.'
  }
];

const FEATURES = [
  {
    icon: Eye,
    title: 'AI Image Recognition',
    desc: 'Perceptual hashing paired with multimodal vision forensics distinguishes scratches, stickers, and brand marks.'
  },
  {
    icon: Sparkles,
    title: 'Intelligent Matching',
    desc: 'Combines semantic meaning, visual traits, time gaps, and transparent rationale into every match score.'
  },
  {
    icon: MapPin,
    title: 'Location Investigation',
    desc: 'Maps movement clues and separates discovery locations from security desks or transit drop-off hubs.'
  },
  {
    icon: ShieldCheck,
    title: 'Ownership Verification',
    desc: 'Issues dynamic, non-leading verification quizzes from a private vault with mandatory human approval.'
  },
  {
    icon: BellRing,
    title: 'Smart Notifications',
    desc: 'Threshold-gated real-time alerts notify owners and finders without spamming duplicate sightings.'
  },
  {
    icon: Lock,
    title: 'Secure Recovery',
    desc: 'EXIF stripping, PII-filtered relay messaging, verified safe exchange hubs, and 6-digit handover OTPs.'
  }
];

const DEMO_STATS = [
  { label: 'Multi-Agent Signals Analyzed', value: '4 Signals', note: 'Visual, Semantic, Geo, Temporal' },
  { label: 'Target Verification Precision', value: '94% (Demo)', note: 'Sample benchmark scenario' },
  { label: 'Privacy Fields Masked Publicly', value: '100%', note: 'EXIF, phones, emails & vault clues' },
  { label: 'Human Confirmation Gate', value: 'Mandatory', note: 'AI assists, humans decide' }
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="bg-slate-50">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#050b1a] text-white border-b border-slate-800/80">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.18),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(139,92,246,0.14),transparent_45%)] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 relative grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs font-semibold">
              <Cpu className="w-3.5 h-3.5 text-violet-400" />
              Autonomous Multi-Agent Investigation Platform
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Lost Something?
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-violet-400 mt-1">
                Let AI Find It.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              An intelligent lost-and-found platform that investigates, matches and helps recover your belongings using AI.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to={user ? '/report/lost' : '/register'}
                className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2 shadow-lg shadow-blue-950/60 transition"
              >
                Report Lost Item <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={user ? '/report/found' : '/explore'}
                className="px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm flex items-center gap-2 transition"
              >
                Report Found Item
              </Link>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-5 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-400" /> EXIF &amp; PII auto-redacted
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-violet-400" /> Human-confirmed ownership
              </span>
            </div>
          </div>

          {/* Visual Representation of AI-Powered Item Investigation */}
          <div className="lg:col-span-6">
            <div className="bg-[#0b142b] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-blue-600/20 text-blue-400">
                    <ScanSearch className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">AI Investigation Console</div>
                    <div className="text-[11px] text-slate-400">Sample Case Preview • Orchestrator Active</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-semibold">
                  91% Match Confidence
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                  <div className="text-blue-400 font-semibold">Visual Fingerprint Agent</div>
                  <p className="text-slate-300">Matte black leather bifold • corner scuff • dHash 8f3a2c91</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                  <div className="text-violet-400 font-semibold">Location Investigation</div>
                  <p className="text-slate-300">Lost: Library Quad → Custody: Central Security Desk (0.4 km)</p>
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Explainable Signal Breakdown (Sample)</span>
                  <span className="text-blue-400">4 / 4 Signals</span>
                </div>
                {[
                  { label: 'Visual Fingerprint', pct: 89, color: 'bg-blue-500' },
                  { label: 'Semantic Meaning', pct: 94, color: 'bg-violet-500' },
                  { label: 'Location Corridor', pct: 90, color: 'bg-sky-400' },
                  { label: 'Temporal Fit', pct: 92, color: 'bg-emerald-400' }
                ].map((sig) => (
                  <div key={sig.label} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>{sig.label}</span>
                      <span className="text-white font-semibold">{sig.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${sig.color}`} style={{ width: `${sig.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                <span>Private Vault: 2 blind verification clues locked</span>
                <Link to="/detective" className="text-blue-400 hover:text-blue-300 font-semibold">
                  Open AI Detective →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-widest text-blue-600">Workflow</span>
          <h2 className="text-3xl font-bold text-slate-900 mt-2">How It Works</h2>
          <p className="text-slate-600 text-sm mt-2">
            From messy report to verified handover in four transparent, privacy-safe stages.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-blue-300 transition space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-[#070f24] text-blue-400 font-extrabold text-sm flex items-center justify-center">
                {item.step}
              </div>
              <h3 className="font-bold text-slate-900">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Key Features */}
      <section id="features" className="bg-white border-y border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-violet-600">Capabilities</span>
            <h2 className="text-3xl font-bold text-slate-900 mt-2">Key Features</h2>
            <p className="text-slate-600 text-sm mt-2">
              Purpose-built to solve inaccurate descriptions, look-alike objects, fake claims, and privacy leaks.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 p-6 transition space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-slate-900">{feat.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Demonstration Statistics Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-[#050b1a] text-white rounded-3xl border border-slate-800 p-8 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-400" /> Demonstration Statistics
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Sample system benchmarks &amp; architecture guarantees for demonstration purposes only.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-300 text-xs font-semibold">
              Demonstration Data
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {DEMO_STATS.map((st) => (
              <div key={st.label} className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1">
                <div className="text-2xl font-extrabold text-blue-400">{st.value}</div>
                <div className="text-sm font-semibold text-white">{st.label}</div>
                <div className="text-xs text-slate-400">{st.note}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
