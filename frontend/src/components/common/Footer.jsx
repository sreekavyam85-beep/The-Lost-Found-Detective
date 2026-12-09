import { Link } from 'react-router-dom';
import { Search, ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#050b1a] text-slate-400 border-t border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-white font-bold">
            <span className="p-1.5 rounded-lg bg-blue-600 text-white">
              <Search className="w-4 h-4" />
            </span>
            <span>Lost &amp; Found Detective</span>
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
            Privacy-first AI investigation &amp; human-confirmed item recovery.
          </p>
        </div>

        <nav className="flex flex-wrap gap-6 text-sm">
          <a href="/#how-it-works" className="hover:text-white transition">About</a>
          <a href="/#features" className="hover:text-white transition">Features</a>
          <Link to="/detective" className="hover:text-white transition">AI Detective</Link>
          <a href="mailto:support@lostfound-detective.local" className="hover:text-white transition">Contact</a>
          <Link to="/explore" className="hover:text-white transition">Privacy</Link>
          <Link to="/register" className="hover:text-white transition">Terms</Link>
        </nav>

        <div className="text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Lost &amp; Found Detective.
        </div>
      </div>
    </footer>
  );
}
