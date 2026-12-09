import DashboardLayout from '../layouts/DashboardLayout.jsx';
import ItemIntakeForm from '../components/items/ItemIntakeForm.jsx';

export default function ReportLostPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-rose-600">Lost Item Intake</span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">Report a Lost Item</h1>
          <p className="text-sm text-slate-600 mt-1">
            Share as much as you remember—our AI Investigation pipeline handles vague descriptions and route clues.
          </p>
        </div>
        <ItemIntakeForm mode="LOST" />
      </div>
    </DashboardLayout>
  );
}
