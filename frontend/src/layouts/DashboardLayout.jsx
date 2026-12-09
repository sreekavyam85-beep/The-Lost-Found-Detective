import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  AlertCircle,
  CheckSquare,
  GitCompare,
  Bell,
  ShieldCheck,
  Truck,
  User,
  PlusCircle,
  Compass
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/detective', label: 'AI Detective', icon: Sparkles },
  { to: '/report/lost', label: 'Report Lost', icon: PlusCircle },
  { to: '/report/found', label: 'Report Found', icon: PlusCircle },
  { to: '/dashboard/lost', label: 'My Lost Items', icon: AlertCircle },
  { to: '/dashboard/found', label: 'My Found Items', icon: CheckSquare },
  { to: '/dashboard/matches', label: 'Potential Matches', icon: GitCompare },
  { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { to: '/dashboard/verification', label: 'Ownership Verification', icon: ShieldCheck },
  { to: '/dashboard/recovery', label: 'Recovery Tracking', icon: Truck },
  { to: '/dashboard/profile', label: 'User Profile', icon: User },
  { to: '/explore', label: 'Public Feed', icon: Compass }
];

export default function DashboardLayout({ children }) {
  const location = useLocation();
  const { user } = useAuth();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
      <aside className="lg:w-64 shrink-0">
        <div className="bg-[#070f24] text-slate-200 rounded-2xl border border-slate-800 p-3 space-y-1 sticky top-20 shadow-lg">
          <div className="px-3 py-2 mb-2 border-b border-slate-800/80">
            <div className="text-xs uppercase tracking-wider text-blue-400 font-bold">Workspace</div>
            <div className="text-sm font-semibold text-white truncate">{user?.full_name}</div>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
