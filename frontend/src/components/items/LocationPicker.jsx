import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { MapPin } from 'lucide-react';

export default function LocationPicker({
  lat,
  lng,
  onSelectCoords,
  markerColor = '#4f46e5',
  heightClass = 'h-56',
  hubs = []
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = lat != null ? Number(lat) : 37.4275;
    const initialLng = lng != null ? Number(lng) : -122.1697;

    const map = L.map(containerRef.current).setView([initialLat, initialLng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    if (lat != null && lng != null) {
      markerRef.current = L.circleMarker([initialLat, initialLng], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: markerColor,
        fillOpacity: 0.95
      }).addTo(map);
    }

    hubs.forEach((hub) => {
      L.circleMarker([hub.lat, hub.lng], {
        radius: 6,
        color: '#0f172a',
        weight: 1.5,
        fillColor: '#10b981',
        fillOpacity: 0.85
      })
        .bindTooltip(`Safe Hub: ${hub.name}`)
        .addTo(map);
    });

    map.on('click', (e) => {
      const clickedLat = Number(e.latlng.lat.toFixed(6));
      const clickedLng = Number(e.latlng.lng.toFixed(6));
      if (markerRef.current) {
        markerRef.current.setLatLng([clickedLat, clickedLng]);
      } else {
        markerRef.current = L.circleMarker([clickedLat, clickedLng], {
          radius: 9,
          color: '#ffffff',
          weight: 2,
          fillColor: markerColor,
          fillOpacity: 0.95
        }).addTo(map);
      }
      onSelectCoords(clickedLat, clickedLng);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || lat == null || lng == null) return;
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (markerRef.current) {
      markerRef.current.setLatLng([numLat, numLng]);
    } else {
      markerRef.current = L.circleMarker([numLat, numLng], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: markerColor,
        fillOpacity: 0.95
      }).addTo(mapRef.current);
    }
    mapRef.current.panTo([numLat, numLng]);
  }, [lat, lng, markerColor]);

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-xl border border-slate-200 overflow-hidden z-0`}
      />
      <p className="text-xs text-slate-500 flex items-center gap-1">
        <MapPin className="w-3.5 h-3.5 text-indigo-600" />
        Click anywhere on the map to pin coordinates{' '}
        {lat != null && lng != null ? `(${lat}, ${lng})` : '(optional)'}.
      </p>
    </div>
  );
}
