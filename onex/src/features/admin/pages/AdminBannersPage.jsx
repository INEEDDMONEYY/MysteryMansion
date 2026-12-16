import BrandLoader from "@/shared/components/Loaders/BrandLoader";
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, ToggleLeft, ToggleRight, Megaphone, Info, AlertTriangle, CheckCircle, Tag, Server, Mail } from 'lucide-react';
import api from '@/shared/utils/api';

const TYPE_META = {
  info:    { label: 'Info',        icon: Info,          ring: 'ring-sky-500/40',    bg: 'bg-sky-950',   text: 'text-sky-300',    badge: 'bg-sky-900 text-sky-300' },
  promo:   { label: 'Promo',       icon: Tag,           ring: 'ring-pink-500/40',   bg: 'bg-pink-950',  text: 'text-pink-300',   badge: 'bg-pink-900 text-pink-300' },
  warning: { label: 'Warning',     icon: AlertTriangle, ring: 'ring-amber-500/40',  bg: 'bg-amber-950', text: 'text-amber-300',  badge: 'bg-amber-900 text-amber-300' },
  success: { label: 'Success',     icon: CheckCircle,   ring: 'ring-emerald-500/40',bg: 'bg-emerald-950',text: 'text-emerald-300',badge: 'bg-emerald-900 text-emerald-300' },
};

const EMPTY_FORM = { title: '', message: '', type: 'info', expiresAt: '' };
const EMPTY_POLL = { question: '', includeYes: false, includeNo: false, customOptions: [] };

export default function AdminBannersPage() {
  const [banners, setBanners]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [form, setForm]         = useState(EMPTY_FORM);
  const [pollForm, setPollForm] = useState(EMPTY_POLL);
  const [polls, setPolls]       = useState([]);
  const [pollLoading, setPollLoading] = useState(true);
  const [pollSaving, setPollSaving] = useState(false);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');
  const [pollError, setPollError] = useState('');
  const pollOptionCount = Number(pollForm.includeYes)
    + Number(pollForm.includeNo)
    + pollForm.customOptions.length;

  const [serverWarnEnabled, setServerWarnEnabled] = useState(
    () => localStorage.getItem('mm_server_issue_disabled') !== 'true'
  );
  const [emailEnabled, setEmailEnabled]     = useState(true);
  const [emailToggling, setEmailToggling]   = useState(false);

  // Load emailEnabled from admin settings
  useEffect(() => {
    api.get('/admin').then(({ data }) => {
      setEmailEnabled(data?.data?.emailEnabled !== false); // default true if undefined
    }).catch(() => {});
  }, []);

  const toggleServerWarn = () => {
    const next = !serverWarnEnabled;
    setServerWarnEnabled(next);
    if (next) {
      localStorage.removeItem('mm_server_issue_disabled');
    } else {
      localStorage.setItem('mm_server_issue_disabled', 'true');
    }
  };

  const toggleEmail = async () => {
    const next = !emailEnabled;
    setEmailEnabled(next); // optimistic — update UI immediately
    setEmailToggling(true);
    try {
      await api.put('/admin', { emailEnabled: next });
    } catch {
      setEmailEnabled(!next); // revert on failure
      setError('Failed to update email setting. Please try again.');
    } finally {
      setEmailToggling(false);
    }
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/banners');
      setBanners(data?.data || []);
    } catch {
      setError('Failed to load banners');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPolls = useCallback(async () => {
    try {
      setPollLoading(true);
      const { data } = await api.get('/polls');
      setPolls(data?.data || []);
    } catch {
      setPollError('Failed to load polls.');
    } finally {
      setPollLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadPolls(); }, [loadPolls]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post('/banners', {
        title: form.title,
        message: form.message,
        type: form.type,
        expiresAt: form.expiresAt || null,
      });
      setForm(EMPTY_FORM);
      load();
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to create banner');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePoll = async (event) => {
    event.preventDefault();
    setPollError('');
    const options = [
      ...(pollForm.includeYes ? ['Yes'] : []),
      ...(pollForm.includeNo ? ['No'] : []),
      ...pollForm.customOptions.map((option) => option.trim()).filter(Boolean),
    ];
    if (!pollForm.question.trim()) return setPollError('Poll question is required.');
    if (options.length < 2 || options.length > 4) {
      return setPollError('Polls need between 2 and 4 answer options.');
    }
    if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
      return setPollError('Poll answer options must be unique.');
    }

    setPollSaving(true);
    try {
      await api.post('/polls', { question: pollForm.question, options });
      setPollForm(EMPTY_POLL);
      await loadPolls();
    } catch (requestError) {
      setPollError(requestError?.response?.data?.error || 'Failed to create poll.');
    } finally {
      setPollSaving(false);
    }
  };

  const handleTogglePoll = async (id) => {
    setPollError('');
    try {
      await api.patch(`/polls/${id}/toggle`);
      await loadPolls();
    } catch {
      setPollError('Failed to update poll status.');
    }
  };

  const handleDeletePoll = async (id) => {
    if (!window.confirm('Delete this poll and its votes?')) return;
    setPollError('');
    try {
      await api.delete(`/polls/${id}`);
      await loadPolls();
    } catch {
      setPollError('Failed to delete poll.');
    }
  };

  const handleToggle = async (id) => {
    try {
      await api.patch(`/banners/${id}/toggle`);
      load();
    } catch {
      setError('Failed to toggle banner');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this banner?')) return;
    try {
      await api.delete(`/banners/${id}`);
      load();
    } catch {
      setError('Failed to delete banner');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-pink-500/10 flex items-center justify-center">
          <Megaphone size={18} className="text-pink-400" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-white">Site Banners</h1>
          <p className="text-xs text-neutral-500">Create announcement banners shown across the platform</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-950 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">{error}</div>
      )}

      {/* Email disabled warning banner */}
      {!emailEnabled && (
        <div className="flex items-start justify-between gap-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl px-5 py-4">
          <div className="flex items-start gap-3">
            <Mail size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-300">Transactional emails are disabled</p>
              <p className="text-xs text-amber-400/70 mt-0.5">
                Welcome emails, password resets, platform update notifications, and account deletion emails are all being skipped.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleEmail}
            disabled={emailToggling}
            className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30 transition-colors disabled:opacity-50"
          >
            Re-enable
          </button>
        </div>
      )}

      {/* System Banners — always-on safeguards */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-neutral-300 mb-1">System Banners</h2>
        <p className="text-xs text-neutral-500 mb-4">Built-in platform safeguards. These are not stored in the database — they are code-level warnings.</p>

        <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-neutral-800 border border-neutral-700">
          <div className="flex items-start gap-3">
            <Server size={16} className="text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">Server Issue Warning</p>
              <p className="text-xs text-neutral-400 mt-0.5">
                Shows a red banner to all visitors if the backend does not respond within 80 seconds.
                Disable only if you are actively deploying and don't want users to see the warning.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleServerWarn}
            className="flex items-center gap-1.5 shrink-0 text-xs font-medium transition-colors"
          >
            {serverWarnEnabled
              ? <ToggleRight size={22} className="text-emerald-400" />
              : <ToggleLeft  size={22} className="text-neutral-500" />}
            <span className={serverWarnEnabled ? 'text-emerald-400' : 'text-neutral-500'}>
              {serverWarnEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </button>
        </div>

        {/* Email toggle */}
        <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-neutral-800 border border-neutral-700 mt-3">
          <div className="flex items-start gap-3">
            <Mail size={16} className="text-blue-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">Transactional Emails</p>
              <p className="text-xs text-neutral-400 mt-0.5">
                Controls all outgoing emails — welcome emails, password resets, platform update notifications, and account deletion emails.
                Disable before maintenance to prevent emails firing during deployments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleEmail}
            disabled={emailToggling}
            className="flex items-center gap-1.5 shrink-0 text-xs font-medium transition-colors disabled:opacity-50"
          >
            {emailEnabled
              ? <ToggleRight size={22} className="text-emerald-400" />
              : <ToggleLeft  size={22} className="text-neutral-500" />}
            <span className={emailEnabled ? 'text-emerald-400' : 'text-neutral-500'}>
              {emailEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </button>
        </div>
      </div>

      {/* Create Form */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-neutral-300 mb-4">New Banner</h2>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Title *</label>
              <input
                required
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Summer Sale Live Now"
                className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-pink-500"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Type</label>
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500"
              >
                {Object.entries(TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-neutral-400 mb-1">Message *</label>
            <textarea
              required
              rows={3}
              value={form.message}
              onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
              placeholder="Enter the banner message shown to all visitors…"
              className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-pink-500 resize-none"
            />
          </div>

          <div className="sm:w-1/2">
            <label className="block text-xs text-neutral-400 mb-1">Expires (optional)</label>
            <input
              type="datetime-local"
              value={form.expiresAt}
              onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 bg-pink-600 hover:bg-pink-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
            >
              <Plus size={15} />
              {saving ? 'Creating…' : 'Create Banner'}
            </button>
          </div>
        </form>
      </div>

      {pollError && (
        <div className="rounded-xl border border-red-800 bg-red-950 px-4 py-3 text-sm text-red-300" role="alert">
          {pollError}
        </div>
      )}

      {/* Polls */}
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 sm:p-6">
        <h2 className="mb-1 text-sm font-semibold text-neutral-300">Create Poll</h2>
        <p className="mb-4 text-xs text-neutral-500">
          Polls are separate from announcement banners and appear in the public poll area.
        </p>
        <form onSubmit={handleCreatePoll} className="space-y-4">
          <div>
            <label htmlFor="poll-question" className="mb-1 block text-xs text-neutral-400">
              Question *
            </label>
            <input
              id="poll-question"
              required
              maxLength={300}
              value={pollForm.question}
              onChange={(event) => setPollForm((current) => ({ ...current, question: event.target.value }))}
              placeholder="Ask your community a question"
              className="w-full rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div>
            <p className="mb-2 text-xs text-neutral-400">Select or enter 2–4 answer options</p>
            <div className="mb-3 flex flex-wrap gap-4">
              {[
                { key: 'includeYes', label: 'Yes' },
                { key: 'includeNo', label: 'No' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 text-sm text-neutral-200">
                  <input
                    type="checkbox"
                    checked={pollForm[key]}
                    disabled={!pollForm[key] && pollOptionCount >= 4}
                    onChange={(event) => setPollForm((current) => ({ ...current, [key]: event.target.checked }))}
                    className="accent-pink-500"
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="space-y-2">
              {pollForm.customOptions.map((option, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    required
                    maxLength={80}
                    value={option}
                    onChange={(event) => setPollForm((current) => ({
                      ...current,
                      customOptions: current.customOptions.map((value, optionIndex) => (
                        optionIndex === index ? event.target.value : value
                      )),
                    }))}
                    placeholder={`Custom answer ${index + 1}`}
                    className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-pink-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setPollForm((current) => ({
                      ...current,
                      customOptions: current.customOptions.filter((_, optionIndex) => optionIndex !== index),
                    }))}
                    aria-label={`Remove custom answer ${index + 1}`}
                    className="rounded-lg px-3 text-neutral-400 hover:bg-neutral-700 hover:text-white"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={pollOptionCount >= 4}
                onClick={() => setPollForm((current) => ({
                  ...current,
                  customOptions: [...current.customOptions, ''],
                }))}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-pink-300 hover:bg-pink-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus size={14} />
                Add custom answer
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pollSaving}
              className="flex items-center gap-2 rounded-xl bg-pink-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-pink-700 disabled:opacity-60"
            >
              <Plus size={15} />
              {pollSaving ? 'Creating…' : 'Create Poll'}
            </button>
          </div>
        </form>

        <div className="mt-8 border-t border-neutral-800 pt-5">
          <h3 className="mb-4 text-sm font-semibold text-neutral-300">All Polls ({polls.length})</h3>
          {pollLoading ? (
            <BrandLoader size="sm" tone="dark" />
          ) : polls.length === 0 ? (
            <p className="py-5 text-center text-sm text-neutral-600">No polls yet. Create one above.</p>
          ) : (
            <div className="space-y-3">
              {polls.map((poll) => (
                <div
                  key={poll._id}
                  className={`rounded-xl border border-neutral-800 bg-neutral-800/60 p-4 ${!poll.active ? 'opacity-55' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white">{poll.question}</p>
                      <p className="mt-1 text-xs text-neutral-400">
                        {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePoll(poll._id)}
                        className="flex items-center gap-1.5 text-xs text-neutral-400 transition-colors hover:text-white"
                        title={poll.active ? 'Deactivate poll' : 'Activate poll'}
                      >
                        {poll.active
                          ? <ToggleRight size={18} className="text-emerald-400" />
                          : <ToggleLeft size={18} className="text-neutral-500" />}
                        {poll.active ? 'Active' : 'Inactive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePoll(poll._id)}
                        className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-red-900/40 hover:text-red-400"
                        title="Delete poll"
                        aria-label={`Delete poll: ${poll.question}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {poll.options.map((option, index) => (
                      <div key={`${option}-${index}`} className="flex justify-between rounded-lg bg-neutral-900 px-3 py-2 text-xs">
                        <span className="text-neutral-300">{option}</span>
                        <span className="text-neutral-500">{poll.voteCounts?.[index] || 0}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Banner List */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-neutral-300 mb-4">
          All Banners
          <span className="ml-2 text-neutral-500 font-normal">({banners.length})</span>
        </h2>

        {loading ? (
          <BrandLoader size="sm" tone="dark" />
        ) : banners.length === 0 ? (
          <div className="text-center py-10 text-neutral-600 text-sm">No banners yet. Create one above.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {banners.map((b) => {
              const meta = TYPE_META[b.type] || TYPE_META.info;
              const Icon = meta.icon;
              return (
                <div
                  key={b._id}
                  className={`relative rounded-2xl border border-neutral-800 ${meta.bg} p-4 ring-1 ${meta.ring} ${!b.active ? 'opacity-50' : ''}`}
                >
                  {/* Type badge */}
                  <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full mb-3 ${meta.badge}`}>
                    <Icon size={11} />
                    {meta.label}
                  </span>

                  <h3 className={`text-sm font-semibold ${meta.text} mb-1`}>{b.title}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed mb-3">{b.message}</p>

                  {b.expiresAt && (
                    <p className="text-[10px] text-neutral-500 mb-3">
                      Expires: {new Date(b.expiresAt).toLocaleString()}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggle(b._id)}
                      title={b.active ? 'Deactivate' : 'Activate'}
                      className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
                    >
                      {b.active
                        ? <ToggleRight size={18} className="text-emerald-400" />
                        : <ToggleLeft size={18} />}
                      {b.active ? 'Active' : 'Inactive'}
                    </button>

                    <button
                      onClick={() => handleDelete(b._id)}
                      className="ml-auto p-1.5 rounded-lg hover:bg-red-900/40 text-neutral-500 hover:text-red-400 transition-colors"
                      title="Delete banner"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
