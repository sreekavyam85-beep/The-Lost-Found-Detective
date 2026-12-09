import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Lock, Plus, Trash2, Send, MapPin, X, CheckCircle2 } from 'lucide-react';
import { itemsApi, lostItemsApi, foundItemsApi } from '../../api/endpoints.js';
import LocationPicker from './LocationPicker.jsx';
import VoiceInputButton from '../common/VoiceInputButton.jsx';

const CATEGORIES = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'wallet_bag', label: 'Wallets & Bags' },
  { value: 'keys', label: 'Keys' },
  { value: 'documents_id', label: 'Documents & IDs' },
  { value: 'accessories', label: 'Accessories & Jewelry' },
  { value: 'clothing', label: 'Clothing & Footwear' },
  { value: 'pets', label: 'Pets' },
  { value: 'other', label: 'Other' }
];

export default function ItemIntakeForm({ mode = 'LOST', initialItem = null, onSaved = null }) {
  const isFound = mode === 'FOUND';
  const isEditing = Boolean(initialItem?.id);
  const navigate = useNavigate();

  const [itemName, setItemName] = useState(initialItem?.item_name || '');
  const [category, setCategory] = useState(initialItem?.category || 'electronics');
  const [description, setDescription] = useState(initialItem?.description || '');
  const [color, setColor] = useState(initialItem?.color || '');
  const [brand, setBrand] = useState(initialItem?.brand || '');
  const [locationText, setLocationText] = useState(
    (isFound ? initialItem?.found_location : initialItem?.lost_location) || ''
  );
  const [possibleLocationsText, setPossibleLocationsText] = useState(
    Array.isArray(initialItem?.possible_locations) ? initialItem.possible_locations.join(', ') : ''
  );
  const [lat, setLat] = useState(initialItem?.incident_lat ?? null);
  const [lng, setLng] = useState(initialItem?.incident_lng ?? null);
  const [eventDate, setEventDate] = useState(
    (isFound ? initialItem?.found_date : initialItem?.lost_date) || new Date().toISOString().slice(0, 10)
  );
  const [approxTime, setApproxTime] = useState(
    (isFound ? initialItem?.found_time : initialItem?.lost_time) || '12:00'
  );
  const [distinctiveCharacteristics, setDistinctiveCharacteristics] = useState(
    initialItem?.distinctive_features || ''
  );
  const [custodyType, setCustodyType] = useState(initialItem?.custody_type || 'FINDER_HAND');
  const [custodyLocationText, setCustodyLocationText] = useState(initialItem?.custody_location || '');
  const [hubs, setHubs] = useState([]);
  const [images, setImages] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [privateFacts, setPrivateFacts] = useState([
    { question_hint: 'Hidden mark or contents inside', secret_value: '' }
  ]);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    itemsApi.safeHubs().then((d) => setHubs(d.hubs || [])).catch(() => {});
  }, []);

  const addFiles = (fileList) => {
    const valid = Array.from(fileList || []).filter((f) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
    );
    if (valid.length === 0 && fileList?.length > 0) {
      setError('Only JPEG, PNG, and WEBP images are supported.');
      return;
    }
    setImages((prev) => [...prev, ...valid].slice(0, 4));
  };

  const removeImage = (idx) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSelectHubForCustody = (hubId) => {
    const hub = hubs.find((h) => h.id === hubId);
    if (!hub) return;
    setCustodyLocationText(`${hub.name} — ${hub.address}`);
  };

  const addSecretRow = () => {
    if (privateFacts.length >= 5) return;
    setPrivateFacts([...privateFacts, { question_hint: '', secret_value: '' }]);
  };

  const updateSecretRow = (idx, field, val) => {
    setPrivateFacts(privateFacts.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const removeSecretRow = (idx) => {
    setPrivateFacts(privateFacts.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (itemName.trim().length < 2) {
      setError('Item name must be at least 2 characters.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please provide at least 5 characters in the description.');
      return;
    }
    if (locationText.trim().length < 2) {
      setError(`Please specify the ${isFound ? 'found' : 'lost'} location.`);
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('item_name', itemName.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      if (color.trim()) fd.append('color', color.trim());
      if (brand.trim()) fd.append('brand', brand.trim());
      if (distinctiveCharacteristics.trim()) {
        fd.append('distinctive_features', distinctiveCharacteristics.trim());
      }

      if (lat != null) fd.append('incident_lat', String(lat));
      if (lng != null) fd.append('incident_lng', String(lng));

      if (isFound) {
        fd.append('found_location', locationText.trim());
        fd.append('found_date', eventDate);
        if (approxTime) fd.append('found_time', approxTime);
        fd.append('custody_type', custodyType);
        if (custodyLocationText.trim()) fd.append('custody_location', custodyLocationText.trim());
      } else {
        fd.append('lost_location', locationText.trim());
        fd.append('lost_date', eventDate);
        if (approxTime) fd.append('lost_time', approxTime);
      }
      if (possibleLocationsText.trim()) {
        fd.append('possible_locations', possibleLocationsText.trim());
      }

      const validFacts = privateFacts.filter((f) => f.question_hint.trim() && f.secret_value.trim());
      if (validFacts.length > 0 && !isEditing) {
        fd.append('private_facts', JSON.stringify(validFacts));
      }

      images.forEach((file) => fd.append('images', file));

      let res;
      if (isEditing) {
        res = isFound
          ? await foundItemsApi.update(initialItem.id, fd)
          : await lostItemsApi.update(initialItem.id, fd);
        setSuccessMsg('Report updated successfully!');
        if (onSaved) onSaved(res.item);
      } else {
        res = isFound ? await foundItemsApi.create(fd) : await lostItemsApi.create(fd);
        setSuccessMsg('Report saved to database successfully!');
        if (onSaved) {
          onSaved(res.item);
        } else {
          setTimeout(() => navigate(isFound ? '/dashboard/found' : '/dashboard/lost'), 500);
        }
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to save report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {successMsg}
        </div>
      )}

      {/* Core Item Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">1. Item Details</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Item Name *</label>
            <input
              type="text"
              required
              minLength={2}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={isFound ? 'e.g., Silver wireless earbuds case' : 'e.g., Black leather bifold wallet'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Colour</label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g., Matte black, navy blue"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Brand</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g., Apple, Sony, Bellroy"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-slate-700">Description *</label>
            <VoiceInputButton
              onTranscript={(text) => setDescription((prev) => (prev ? `${prev} ${text}` : text))}
            />
          </div>
          <textarea
            required
            minLength={5}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the item, surroundings, or route taken (any language supported). Personal phone/email/IDs are automatically scrubbed from public views."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Distinctive Characteristics {isFound ? '(Kept private from public listings)' : ''}
          </label>
          <input
            type="text"
            value={distinctiveCharacteristics}
            onChange={(e) => setDistinctiveCharacteristics(e.target.value)}
            placeholder="e.g., Minor corner scuff, custom engraving, sticker inside"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Drag and Drop Image Upload */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 shadow-sm">
        <label className="block text-base font-bold text-slate-900 flex items-center gap-2">
          <Upload className="w-4 h-4 text-blue-600" /> 2. Image Upload (Drag &amp; Drop, up to 4)
        </label>
        <p className="text-xs text-slate-500">EXIF &amp; GPS metadata are automatically stripped before storage.</p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`border-2 border-dashed rounded-2xl p-6 text-center transition ${
            isDragging ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-slate-50/60'
          }`}
        >
          <Upload className="w-7 h-7 mx-auto text-blue-600 mb-2" />
          <p className="text-sm text-slate-700 font-medium">Drag and drop item photos here, or click to browse</p>
          <p className="text-xs text-slate-500 mt-0.5">JPEG, JPG, PNG, WEBP up to 5 MB each</p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => addFiles(e.target.files)}
            className="mt-3 text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-4 file:rounded-xl file:border-0 file:bg-blue-600 file:text-white file:font-semibold hover:file:bg-blue-500 cursor-pointer"
          />
        </div>

        {images.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-2">
            {images.map((f, idx) => (
              <div key={idx} className="relative w-24 h-24 rounded-xl overflow-hidden border border-slate-200">
                <img src={URL.createObjectURL(f)} alt={f.name} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
                  aria-label="Remove image"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Location, Date & Time */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-blue-600" /> 3. {isFound ? 'Found' : 'Lost'} Location &amp; Timeframe
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {isFound ? 'Found Date *' : 'Lost Date *'}
            </label>
            <input
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Approximate Time *</label>
            <input
              type="time"
              required
              value={approxTime}
              onChange={(e) => setApproxTime(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {isFound ? 'Found Location *' : 'Primary Lost Location *'}
          </label>
          <input
            type="text"
            required
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder={isFound ? 'e.g., North Transit platform bench' : 'e.g., Green Library 2nd floor study tables'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm mb-3"
          />
          <div className="mb-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Other Possible Locations / Stops Along Route (comma-separated, optional)
            </label>
            <input
              type="text"
              value={possibleLocationsText}
              onChange={(e) => setPossibleLocationsText(e.target.value)}
              placeholder="e.g., Campus Cafeteria, Main Quad Bench, North Transit Gate"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          {!isEditing && (
            <LocationPicker
              lat={lat}
              lng={lng}
              onSelectCoords={(lt, lg) => {
                setLat(lt);
                setLng(lg);
              }}
              markerColor={isFound ? '#10b981' : '#2563eb'}
              hubs={hubs}
            />
          )}
        </div>

        {isFound && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Current Custody</label>
                <select
                  value={custodyType}
                  onChange={(e) => setCustodyType(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="FINDER_HAND">Holding item safely</option>
                  <option value="DESK">Turned in at Lost &amp; Found Desk</option>
                  <option value="SECURITY">Turned in at Security Office</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Drop-off Hub Preset</label>
                <select
                  onChange={(e) => handleSelectHubForCustody(e.target.value)}
                  defaultValue=""
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="" disabled>Select safe hub (optional)...</option>
                  {hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.zone})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              type="text"
              value={custodyLocationText}
              onChange={(e) => setCustodyLocationText(e.target.value)}
              placeholder="Current drop-off / custody location (if moved from where found)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        )}
      </div>

      {/* Private Ownership Vault */}
      {!isEditing && (
        <div className="bg-[#070f24] text-white rounded-2xl border border-slate-800 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold flex items-center gap-2 text-sm">
                <Lock className="w-4 h-4 text-blue-400" /> 4. Private Identifying Details (Hidden from Public)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Keep serial suffixes, contents inside pockets, or lockscreen notes private for ownership verification.
              </p>
            </div>
            <button
              type="button"
              onClick={addSecretRow}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add Clue
            </button>
          </div>

          <div className="space-y-2.5">
            {privateFacts.map((row, idx) => (
              <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={row.question_hint}
                  onChange={(e) => updateSecretRow(idx, 'question_hint', e.target.value)}
                  placeholder="Topic (e.g., card inside slot)"
                  className="sm:col-span-5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500"
                />
                <input
                  type="text"
                  value={row.secret_value}
                  onChange={(e) => updateSecretRow(idx, 'secret_value', e.target.value)}
                  placeholder="Secret value (never published)"
                  className="sm:col-span-6 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => removeSecretRow(idx)}
                  className="sm:col-span-1 p-2 text-slate-400 hover:text-rose-400"
                  title="Remove clue"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 shadow-lg transition"
      >
        <Send className="w-4 h-4" />
        {submitting
          ? 'Saving...'
          : isEditing
          ? 'Save Changes'
          : isFound
          ? 'Submit Found Item Report'
          : 'Submit Lost Item Report'}
      </button>
    </form>
  );
}
