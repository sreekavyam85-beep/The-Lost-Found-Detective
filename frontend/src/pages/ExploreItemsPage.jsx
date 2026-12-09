import { useEffect, useState, useCallback } from 'react';
import { Search, Shield } from 'lucide-react';
import { lostItemsApi, foundItemsApi } from '../api/endpoints.js';
import ItemCard from '../components/items/ItemCard.jsx';

export default function ExploreItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        category: category || undefined,
        q: q || undefined
      };
      const [lostData, foundData] = await Promise.all([
        type === 'FOUND' ? Promise.resolve({ items: [] }) : lostItemsApi.listPublic(params),
        type === 'LOST' ? Promise.resolve({ items: [] }) : foundItemsApi.listPublic(params)
      ]);
      const combined = [...(lostData.items || []), ...(foundData.items || [])].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
      setItems(combined);
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load public items.');
    } finally {
      setLoading(false);
    }
  }, [type, category, q]);

  useEffect(() => {
    fetchItems();
  }, [type, category]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchItems();
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Privacy-Safe Public Feed</h1>
          <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-1">
            <Shield className="w-4 h-4 text-emerald-600" />
            PII, EXIF metadata, and sensitive found-item details are automatically hidden from public view.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search keywords or area..."
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="">All Types</option>
            <option value="LOST">Lost</option>
            <option value="FOUND">Found</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="">All Categories</option>
            <option value="electronics">Electronics</option>
            <option value="wallet_bag">Wallets &amp; Bags</option>
            <option value="keys">Keys</option>
            <option value="documents_id">Documents / IDs</option>
            <option value="accessories">Accessories</option>
            <option value="clothing">Clothing</option>
            <option value="other">Other</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Filter
          </button>
        </form>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
          No matching reports found.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
