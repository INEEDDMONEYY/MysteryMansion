import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Image, Pencil, Plus, Trash2 } from 'lucide-react';
import api from '@/shared/utils/api';

const AD_FORMATS = {
  header: [
    { value: 'leaderboard', label: 'Leaderboard', width: 728, height: 90, description: 'Standard header advertisement' },
    { value: 'large_leaderboard', label: 'Large Leaderboard', width: 970, height: 90, description: 'Wide desktop header' },
    { value: 'billboard', label: 'Billboard', width: 970, height: 250, description: 'Premium header advertisement' },
    { value: 'banner', label: 'Banner', width: 468, height: 60, description: 'Smaller header placement' },
  ],
  sidebar: [
    { value: 'medium_rectangle', label: 'Medium Rectangle', width: 300, height: 250, description: 'Standard sidebar advertisement' },
    { value: 'large_rectangle', label: 'Large Rectangle', width: 336, height: 280, description: 'Larger sidebar advertisement' },
    { value: 'half_page', label: 'Half Page', width: 300, height: 600, description: 'Premium vertical advertisement' },
    { value: 'wide_skyscraper', label: 'Wide Skyscraper', width: 160, height: 600, description: 'Narrow vertical sidebar' },
    { value: 'skyscraper', label: 'Skyscraper', width: 120, height: 600, description: 'Small vertical sidebar' },
  ],
};

const EMPTY_FORM = {
  name: '',
  placement: 'header',
  size: 'leaderboard',
  clickUrl: '',
  imageUrl: '',
  imagePublicId: '',
  isActive: true,
};

const fieldClassName =
  'w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-pink-500 focus:outline-none';

function getErrorMessage(error, fallback) {
  return error?.response?.data?.error || fallback;
}

function AdvertisementCard({ advertisement, onEdit, onToggle, onDelete, busy }) {
  const format = AD_FORMATS[advertisement.placement]?.find(
    (item) => item.value === advertisement.size,
  );
  const placementLabel = advertisement.placement === 'header' ? 'Header' : 'Sidebar';

  return (
    <article className="min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900">
      <div className="flex items-start gap-3 p-4">
        <img
          src={advertisement.imageUrl}
          alt=""
          className="h-20 w-24 shrink-0 rounded-lg bg-neutral-950 object-contain"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-semibold text-white">{advertisement.name}</h3>
            <span className={`rounded-full px-2 py-0.5 text-xs ${advertisement.isActive ? 'bg-emerald-950 text-emerald-300' : 'bg-neutral-800 text-neutral-400'}`}>
              {advertisement.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            {placementLabel} · {format ? `${format.width} × ${format.height}` : advertisement.size}
          </p>
          <a
            href={advertisement.clickUrl}
            target={advertisement.clickUrl.startsWith('/') ? undefined : '_blank'}
            rel="noopener noreferrer"
            className="mt-2 inline-flex max-w-full items-center gap-1 break-all text-xs text-pink-300 hover:text-pink-200"
          >
            <span className="break-all">{advertisement.clickUrl}</span>
            <ExternalLink size={12} className="shrink-0" />
          </a>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-neutral-800 px-4 py-3">
        <button type="button" disabled={busy} onClick={() => onToggle(advertisement)} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-50">
          {advertisement.isActive ? 'Deactivate' : 'Activate'}
        </button>
        <button type="button" disabled={busy} onClick={() => onEdit(advertisement)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-50">
          <Pencil size={13} /> Edit
        </button>
        <button type="button" disabled={busy} onClick={() => onDelete(advertisement)} className="inline-flex items-center gap-1 rounded-lg border border-red-900/70 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950 disabled:opacity-50">
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </article>
  );
}

export default function AdminAdvertisementsPage() {
  const [advertisements, setAdvertisements] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedFormat = useMemo(
    () => AD_FORMATS[form.placement].find((item) => item.value === form.size),
    [form.placement, form.size],
  );

  const imagePreviewUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : ''),
    [imageFile],
  );
  useEffect(() => () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
  }, [imagePreviewUrl]);

  const loadAdvertisements = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/advertisements');
      setAdvertisements(Array.isArray(data?.data) ? data.data : []);
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Failed to load advertisements.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdvertisements();
  }, [loadAdvertisements]);

  const updateForm = (event) => {
    const { name, value, checked, type } = event.target;
    if (name === 'placement') {
      setForm((current) => ({
        ...current,
        placement: value,
        size: AD_FORMATS[value][0].value,
      }));
      return;
    }
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setImageFile(null);
    setNotice('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      let imageUrl = form.imageUrl;
      let imagePublicId = form.imagePublicId;
      if (imageFile) {
        const upload = new FormData();
        upload.append('image', imageFile);
        const { data: uploadResponse } = await api.post(
          '/admin/advertisements/upload-image',
          upload,
        );
        imageUrl = uploadResponse?.data?.imageUrl || '';
        imagePublicId = uploadResponse?.data?.imagePublicId || '';
        if (!imageUrl) throw new Error('Image upload did not return an image URL.');
      }

      const payload = { ...form, imageUrl, imagePublicId };
      if (form._id) {
        await api.put(`/admin/advertisements/${form._id}`, payload);
        setNotice('Advertisement updated.');
      } else {
        await api.post('/admin/advertisements', payload);
        setNotice('Advertisement created.');
      }

      setForm(EMPTY_FORM);
      setImageFile(null);
      await loadAdvertisements();
    } catch (requestError) {
      setError(getErrorMessage(requestError, requestError.message || 'Failed to save advertisement.'));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (advertisement) => {
    setForm({
      _id: advertisement._id,
      name: advertisement.name,
      placement: advertisement.placement,
      size: advertisement.size,
      clickUrl: advertisement.clickUrl,
      imageUrl: advertisement.imageUrl,
      imagePublicId: advertisement.imagePublicId || '',
      isActive: advertisement.isActive,
    });
    setImageFile(null);
    setError('');
    setNotice('');
    document.getElementById('advertisement-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleToggle = async (advertisement) => {
    setBusyId(advertisement._id);
    setError('');
    try {
      const { _id, ...payload } = advertisement;
      await api.put(`/admin/advertisements/${_id}`, {
        ...payload,
        isActive: !advertisement.isActive,
      });
      await loadAdvertisements();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Failed to update advertisement status.'));
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (advertisement) => {
    if (!window.confirm(`Delete "${advertisement.name}"?`)) return;
    setBusyId(advertisement._id);
    setError('');
    try {
      await api.delete(`/admin/advertisements/${advertisement._id}`);
      setAdvertisements((current) => current.filter((item) => item._id !== advertisement._id));
      if (form._id === advertisement._id) resetForm();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Failed to delete advertisement.'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <header>
        <h1 className="text-xl font-semibold text-white">Advertisements</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Manage homepage header and sidebar ads. One active ad per placement is selected randomly on each homepage load.
        </p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 px-4 py-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">{notice}</p>}

      <form id="advertisement-form" onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-white">{form._id ? 'Edit advertisement' : 'Add advertisement'}</h2>
          {form._id && <button type="button" onClick={resetForm} className="text-sm text-neutral-400 hover:text-white">Cancel edit</button>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm text-neutral-300">
            <span>Ad name</span>
            <input name="name" value={form.name} onChange={updateForm} required maxLength={100} className={fieldClassName} placeholder="Homepage summer promotion" />
          </label>

          <label className="space-y-1.5 text-sm text-neutral-300">
            <span>Placement</span>
            <select name="placement" value={form.placement} onChange={updateForm} className={fieldClassName}>
              <option value="header">Header — homepage only</option>
              <option value="sidebar">Sidebar — homepage only</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1.5 text-sm text-neutral-300">
          <span>Ad size</span>
          <select name="size" value={form.size} onChange={updateForm} className={fieldClassName}>
            {AD_FORMATS[form.placement].map((format) => (
              <option key={format.value} value={format.value}>
                {format.label} | {format.width} × {format.height} | {format.description}
              </option>
            ))}
          </select>
        </label>
        {selectedFormat && <p className="-mt-2 text-xs text-neutral-500">Display dimensions: {selectedFormat.width} × {selectedFormat.height} px. The creative scales down on narrow screens.</p>}

        <label className="block space-y-1.5 text-sm text-neutral-300">
          <span>Click-through URL</span>
          <input name="clickUrl" value={form.clickUrl} onChange={updateForm} required maxLength={2048} className={fieldClassName} inputMode="url" placeholder="https://example.com or /internal-page" />
        </label>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="block space-y-1.5 text-sm text-neutral-300">
            <span>Ad image</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.gif,.webp,.avif,.heic,.heif,image/jpeg,image/png,image/gif,image/webp,image/avif,image/heic,image/heif"
              onChange={(event) => setImageFile(event.target.files?.[0] || null)}
              className="block w-full text-sm text-neutral-300 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-700 file:px-3 file:py-2 file:text-sm file:text-white hover:file:bg-neutral-600"
            />
            <span className="block text-xs text-neutral-500">JPEG, PNG, GIF, WebP, AVIF, HEIC, or HEIF; max 8 MB.{form.imageUrl && !imageFile ? ' Leave empty to keep the current image.' : ''}</span>
          </label>

          {(imagePreviewUrl || form.imageUrl) && (
            <img src={imagePreviewUrl || form.imageUrl} alt="Advertisement preview" className="h-20 w-32 rounded-lg bg-neutral-950 object-contain" />
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-neutral-300">
          <input type="checkbox" name="isActive" checked={form.isActive} onChange={updateForm} className="h-4 w-4 accent-pink-500" />
          Active and eligible for homepage rotation
        </label>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-50">
            {form._id ? <Pencil size={16} /> : <Plus size={16} />}
            {saving ? 'Saving…' : form._id ? 'Save changes' : 'Add advertisement'}
          </button>
          {form._id && <button type="button" onClick={resetForm} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-800">Cancel</button>}
        </div>
      </form>

      {loading ? (
        <p className="py-6 text-center text-sm text-neutral-400">Loading advertisements…</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {['header', 'sidebar'].map((placement) => {
            const placementAds = advertisements.filter((advertisement) => advertisement.placement === placement);
            return (
              <section key={placement} className="min-w-0 space-y-3">
                <h2 className="font-semibold text-white">{placement === 'header' ? 'Header ads' : 'Sidebar ads'} <span className="text-sm font-normal text-neutral-500">({placementAds.length})</span></h2>
                {placementAds.length ? placementAds.map((advertisement) => (
                  <AdvertisementCard
                    key={advertisement._id}
                    advertisement={advertisement}
                    onEdit={handleEdit}
                    onToggle={handleToggle}
                    onDelete={handleDelete}
                    busy={busyId === advertisement._id}
                  />
                )) : (
                  <div className="rounded-xl border border-dashed border-neutral-700 p-6 text-center text-sm text-neutral-500">
                    <Image size={20} className="mx-auto mb-2 opacity-70" />
                    No {placement} ads added yet.
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
