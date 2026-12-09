import DashboardLayout from '../layouts/DashboardLayout.jsx';
import ItemIntakeForm from '../components/items/ItemIntakeForm.jsx';

export default function ReportFoundPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Found Item Intake</span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">Report a Found Item</h1>
          <p className="text-sm text-slate-600 mt-1">
            Protect sensitive details inside the Private Vault so only the rightful owner can verify ownership.
          </p>
        </div>
        <ItemIntakeForm mode="FOUND" />
      </div>
    </DashboardLayout>
  );
}
