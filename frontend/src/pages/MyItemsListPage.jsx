import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Pencil, Trash2, MapPin, Calendar, Image as ImageIcon, X } from 'lucide-react';
import { lostItemsApi, foundItemsApi } from '../api/endpoints.js';
import { resolveUploadUrl } from '../api/axiosClient.js';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import ItemIntakeForm from '../components/items/ItemIntakeForm.jsx';

export default function MyItemsListPage({ reportType = 'LOST' }) {
  const isFound = reportType === 'FOUND';
  const api = isFound ? foundItemsApi : lostItemsApi;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.myReports();
      setItems(data.items || []);
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load your reports.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (id) => {
    setDeletingId(id);
    setError('');
    try {
      await api.remove(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not delete report.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isFound ? 'My Found Items' : 'My Lost Items'}
            </h1>
            <p className="text-sm text-slate-600">
              {isFound
                ? 'Manage items you found, update custody status, or edit details.'
                : 'Manage your lost item reports, edit descriptions, or remove closed listings.'}
            </p>
          </div>
          <Link
            to={isFound ? '/report/found' : '/report/lost'}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" /> Report {isFound ? 'Found' : 'Lost'} Item
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
        )}

        {editingItem && (
          <div className="bg-slate-100 rounded-3xl border border-slate-300 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Edit Report: {editingItem.item_name}</h2>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ItemIntakeForm
              mode={reportType}
              initialItem={editingItem}
              onSaved={() => {
                setEditingItem(null);
                load();
              }}
            />
          </div>
        )}

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              You have not submitted any {isFound ? 'found' : 'lost'} reports yet.
            </p>
            <Link
              to={isFound ? '/report/found' : '/report/lost'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
            >
              <PlusCircle className="w-4 h-4" /> Submit Report
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((it) => {
              const thumb = it.image_path ? resolveUploadUrl(it.image_path) : null;
              const loc = isFound ? it.found_location : it.lost_location;
              const dateVal = isFound ? it.found_date : it.lost_date;

              return (
                <div
                  key={it.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="h-40 bg-slate-100 relative flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={it.item_name} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-400" />
                    )}
                    <div className="absolute top-3 left-3 flex gap-1.5">
                      <StatusBadge value={it.report_type} />
                      <StatusBadge value={it.status} />
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="text-xs font-semibold uppercase text-blue-600 mb-0.5">
                        {it.category} {it.brand ? `• ${it.brand}` : ''}
                      </div>
                      <Link to={`/items/${it.id}`} className="font-bold text-slate-900 hover:text-blue-700 line-clamp-1">
                        {it.item_name}
                      </Link>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{it.description}</p>
                      <div className="mt-2 space-y-1 text-xs text-slate-500">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{loc}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>{dateVal}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setEditingItem(it)}
                        className="flex-1 py-1.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete(it.id)}
                        disabled={deletingId === it.id}
                        className="flex-1 py-1.5 px-3 rounded-xl border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {deletingId === it.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
