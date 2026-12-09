import { useState } from 'react';
import { User, Save, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../api/endpoints.js';
import DashboardLayout from '../layouts/DashboardLayout.jsx';

export default function ProfileSettingsPage() {
  const { user, reloadUser } = useAuth();
  const prefs = user?.notification_prefs || {};

  const [inApp, setInApp] = useState(prefs.in_app ?? true);
  const [emailAlerts, setEmailAlerts] = useState(prefs.email ?? false);
  const [minScore, setMinScore] = useState(prefs.min_match_score ?? 55);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      await authApi.updatePrefs({
        in_app: inApp,
        email: emailAlerts,
        min_match_score: Number(minScore)
      });
      await reloadUser();
      setSavedMsg('Notification preferences updated.');
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <User className="w-6 h-6 text-blue-600" /> User Profile &amp; Privacy Settings
          </h1>
          <p className="text-sm text-slate-600">
            Manage your account information and match alert thresholds.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 shadow-sm">
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Full Name</span>
              <span className="font-semibold text-slate-900">{user?.full_name}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Email (Private)</span>
              <span className="font-semibold text-slate-900">{user?.email}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Role</span>
              <span className="font-semibold uppercase text-blue-700">{user?.role}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <h2 className="font-bold text-slate-900 text-base">Notification Preferences</h2>

          {savedMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {savedMsg}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
          )}

          <label className="flex items-center gap-3 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={inApp}
              onChange={(e) => setInApp(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Enable real-time in-app notifications
          </label>

          <label className="flex items-center gap-3 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Enable SMTP email notifications (when configured on server)
          </label>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Minimum Match Confidence to Alert ({minScore}%)
            </label>
            <input
              type="range"
              min={40}
              max={95}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
