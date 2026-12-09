import { Link } from 'react-router-dom';
import { MapPin, Clock, Sparkles, Image as ImageIcon } from 'lucide-react';
import StatusBadge from '../common/StatusBadge.jsx';
import { resolveUploadUrl } from '../../api/axiosClient.js';

export default function ItemCard({ item }) {
  const rawImage = item.image_path || item.images?.[0]?.public_url || '';
  const thumb = rawImage ? resolveUploadUrl(rawImage) : null;
  const title = item.item_name || item.title;
  const summary = item.description || item.public_summary;
  const locationText = item.lost_location || item.found_location || item.incident_location_text;
  const dateText = item.lost_date || item.found_date || (item.event_time_start ? new Date(item.event_time_start).toLocaleDateString() : '');

  return (
    <Link
      to={`/items/${item.id}`}
      className="group bg-white rounded-2xl border border-slate-200 hover:border-blue-300 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col"
    >
      <div className="h-44 bg-slate-100 relative overflow-hidden flex items-center justify-center">
        {thumb ? (
          <img
            src={thumb}
            alt={title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="flex flex-col items-center text-slate-400">
            <ImageIcon className="w-9 h-9 mb-1" />
            <span className="text-xs">No photo provided</span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex gap-1.5">
          <StatusBadge value={item.report_type} />
          <StatusBadge value={item.status} />
        </div>
        {item.match_count > 0 && (
          <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center gap-1 shadow">
            <Sparkles className="w-3.5 h-3.5" /> {item.match_count} match{item.match_count > 1 ? 'es' : ''}
          </span>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
            <span className="uppercase tracking-wide font-semibold text-blue-600">
              {item.category || 'Uncategorized'}
            </span>
            {item.brand && <span className="font-medium text-slate-700">{item.brand}</span>}
          </div>
          <h3 className="font-bold text-slate-900 group-hover:text-blue-700 line-clamp-1">{title}</h3>
          <p className="text-sm text-slate-600 mt-1 line-clamp-2">{summary}</p>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">
              {locationText}
              {item.custody_location ? ` • Held at: ${item.custody_location}` : ''}
            </span>
          </div>
          {dateText && (
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{dateText}</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
