import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Bell,
  LayoutDashboard,
  LogOut,
  CheckCheck,
  Menu,
  X,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const isLanding = location.pathname === '/';

  return (
    <header className="sticky top-0 z-40 bg-[#050b1a]/95 backdrop-blur-md text-white border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 font-bold tracking-tight text-base sm:text-lg shrink-0">
          <span className="p-2 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-md shadow-blue-950/50">
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
          <span>
            Lost &amp; Found <span className="text-blue-400">Detective</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <Link to="/" className="hover:text-white transition">Home</Link>
          {isLanding ? (
            <>
              <a href="#how-it-works" className="hover:text-white transition">How It Works</a>
              <a href="#features" className="hover:text-white transition">Features</a>
            </>
          ) : (
            <>
              <Link to="/explore" className="hover:text-white transition">Explore</Link>
              <Link to="/detective" className="hover:text-white flex items-center gap-1.5 text-blue-300 transition">
                <Sparkles className="w-3.5 h-3.5" /> AI Detective
              </Link>
            </>
          )}
          {user && (
            <>
              <Link to="/dashboard" className="hover:text-white flex items-center gap-1.5 transition">
                <LayoutDashboard className="w-4 h-4" /> Dashboard
              </Link>
              {(user.role === 'moderator' || user.role === 'admin') && (
                <Link to="/admin" className="hover:text-white flex items-center gap-1.5 text-violet-300 transition">
                  <ShieldCheck className="w-4 h-4" /> Admin
                </Link>
              )}
            </>
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5 text-slate-200" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-semibold text-sm">Detective Alerts</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-sm text-slate-500">No alerts yet.</div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              markRead(n.id);
                              setNotifOpen(false);
                              if (n.link_url) navigate(n.link_url);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${
                              n.is_read ? 'opacity-70' : 'bg-blue-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-blue-700">{n.title}</span>
                              {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                            </div>
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2">{n.body}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-800">
                <Link to="/dashboard/profile" className="text-right hover:opacity-80">
                  <div className="text-xs font-semibold text-white">{user.full_name}</div>
                  <div className="text-[11px] text-slate-400 uppercase">{user.role}</div>
                </Link>
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-white transition"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-900/40 transition"
              >
                Get Started
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#050b1a] px-4 py-4 space-y-2 text-sm">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">Home</Link>
          <a href="/#how-it-works" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">How It Works</a>
          <a href="/#features" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">Features</a>
          <Link to="/explore" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">Explore Feed</Link>
          <Link to="/detective" onClick={() => setMobileOpen(false)} className="block py-2 text-blue-300 font-semibold">AI Detective</Link>
          {user ? (
            <>
              <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="block py-2 text-white font-semibold">Dashboard</Link>
              <Link to="/report/lost" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">Report Lost Item</Link>
              <Link to="/report/found" onClick={() => setMobileOpen(false)} className="block py-2 text-slate-200">Report Found Item</Link>
              <button onClick={handleLogout} className="block py-2 text-rose-400 font-medium">Log out</button>
            </>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-xl border border-slate-700 text-white">Login</Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-xl bg-blue-600 text-white font-semibold">Get Started</Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
