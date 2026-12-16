import BrandLoader from "@/shared/components/Loaders/BrandLoader";
import { useState, useEffect, useRef } from 'react';
import {
  Send, Users, User, Search, CheckCircle2, XCircle, Loader2, Mail, Tag, Eye, X,
  ChevronDown, Bold, Italic, Underline, Heading2, List, ListOrdered, Link2, ImagePlus,
} from 'lucide-react';
import api from '@/shared/utils/api';

async function uploadEmailImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  const { data } = await api.post('/admin/email-users/image', formData);
  return data;
}

function RichTextEditor({ value, onChange }) {
  const editorRef = useRef(null);
  const imageInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const saveSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const selectRange = (range) => {
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    savedRangeRef.current = range.cloneRange();
  };

  const restoreSelection = () => {
    const editor = editorRef.current;
    if (!editor) return null;
    editor.focus();
    let range = savedRangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    selectRange(range);
    return range;
  };

  const updateHtml = () => {
    if (!editorRef.current) return;
    onChange(editorRef.current.innerHTML);
    saveSelection();
  };

  const runCommand = (command, commandValue) => {
    restoreSelection();
    document.execCommand(command, false, commandValue);
    updateHtml();
  };

  const addLink = () => {
    saveSelection();
    const rawUrl = window.prompt('Enter an HTTPS or mailto link');
    if (!rawUrl) {
      restoreSelection();
      return;
    }
    let url;
    try {
      url = new URL(rawUrl.trim());
    } catch {
      restoreSelection();
      return;
    }
    if (!['https:', 'mailto:'].includes(url.protocol)) {
      restoreSelection();
      return;
    }

    const range = restoreSelection();
    if (!range) return;
    if (range.collapsed) {
      const link = document.createElement('a');
      link.href = url.href;
      link.textContent = url.href;
      range.insertNode(link);
      range.setStartAfter(link);
      range.collapse(true);
      selectRange(range);
    } else {
      document.execCommand('createLink', false, url.href);
      const selection = window.getSelection();
      if (selection?.rangeCount) {
        const selectedRange = selection.getRangeAt(0);
        selectedRange.collapse(false);
        selectRange(selectedRange);
      }
    }
    updateHtml();
  };

  const insertImage = (image, file, range) => {
    const editor = editorRef.current;
    if (!editor || !restoreSelection()) return;
    if (range && editor.contains(range.commonAncestorContainer)) {
      selectRange(range);
    }
    const selection = window.getSelection();
    const currentRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!currentRange) return;

    const img = document.createElement('img');
    img.src = image.url;
    img.alt = file.name.replace(/\.[^.]+$/, '');
    const imageWidth = Number(image.width);
    img.width = Number.isFinite(imageWidth) && imageWidth > 0
      ? Math.min(imageWidth, 496)
      : 496;
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';

    currentRange.deleteContents();
    currentRange.insertNode(img);
    currentRange.setStartAfter(img);
    currentRange.collapse(true);
    selectRange(currentRange);
    updateHtml();
  };

  const handleImageChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    saveSelection();
    const cursorRange = savedRangeRef.current?.cloneRange() || null;
    setUploadError('');
    setImageUploading(true);
    try {
      const image = await uploadEmailImage(file);
      insertImage(image, file, cursorRange);
    } catch (error) {
      setUploadError(error.response?.data?.error || 'Image upload failed. Please try again.');
    } finally {
      setImageUploading(false);
    }
  };

  const buttons = [
    { label: 'Bold', icon: Bold, command: 'bold' },
    { label: 'Italic', icon: Italic, command: 'italic' },
    { label: 'Underline', icon: Underline, command: 'underline' },
    { label: 'Heading', icon: Heading2, command: 'formatBlock', value: 'h2' },
    { label: 'Bulleted list', icon: List, command: 'insertUnorderedList' },
    { label: 'Numbered list', icon: ListOrdered, command: 'insertOrderedList' },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-700 bg-neutral-800">
      <div className="flex flex-wrap gap-1 border-b border-neutral-700 p-2" role="toolbar" aria-label="Message formatting">
        {buttons.map(({ label, icon: Icon, command, value: commandValue }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(event) => {
              saveSelection();
              event.preventDefault();
            }}
            onClick={() => runCommand(command, commandValue)}
            disabled={imageUploading}
            className="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white"
          >
            <Icon size={15} />
          </button>
        ))}
        <button
          type="button"
          title="Insert link"
          aria-label="Insert link"
          onMouseDown={(event) => {
            saveSelection();
            event.preventDefault();
          }}
          onClick={addLink}
          disabled={imageUploading}
          className="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white"
        >
          <Link2 size={15} />
        </button>
        <button
          type="button"
          title={imageUploading ? 'Uploading image…' : 'Insert image'}
          aria-label="Insert image"
          onMouseDown={(event) => {
            saveSelection();
            event.preventDefault();
          }}
          onClick={() => imageInputRef.current?.click()}
          disabled={imageUploading}
          className="rounded-lg p-2 text-neutral-300 transition hover:bg-neutral-700 hover:text-white disabled:opacity-50"
        >
          {imageUploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}
        </button>
      </div>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp,image/avif,image/heic,image/heif"
        className="hidden"
        onChange={handleImageChange}
      />
      {uploadError && (
        <p className="px-4 pt-3 text-xs text-red-400" role="alert">{uploadError}</p>
      )}
      <div
        ref={editorRef}
        contentEditable={!imageUploading}
        suppressContentEditableWarning
        role="textbox"
        aria-label="Email message"
        aria-multiline="true"
        onInput={updateHtml}
        onMouseUp={saveSelection}
        onKeyUp={saveSelection}
        onPaste={(event) => {
          event.preventDefault();
          const text = event.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, text);
          updateHtml();
        }}
        className="min-h-44 max-h-[28rem] overflow-y-auto px-4 py-3 text-sm leading-6 text-white outline-none empty:before:text-neutral-500 empty:before:content-['Write_your_message…']"
      />
    </div>
  );
}

export default function AdminEmailUsersPage() {
  // Form state
  const [target, setTarget] = useState('all');
  const [emailType, setEmailType] = useState('promotional');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  // User picker state
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [search, setSearch] = useState('');

  // Promo code picker state
  const [promoCodes, setPromoCodes] = useState([]);
  const [promoPickerOpen, setPromoPickerOpen] = useState(false);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null); // { sent, failed, total } | null
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [previewAccountType, setPreviewAccountType] = useState('provider');

  // Load users for individual picker
  useEffect(() => {
    setUsersLoading(true);
    api.get('/admin/users')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data?.data || data?.users || [];
        setUsers(list.filter((u) => u.role !== 'admin'));
      })
      .catch(() => setUsers([]))
      .finally(() => setUsersLoading(false));
  }, []);

  // Load active promo codes
  useEffect(() => {
    api.get('/admin/promo-codes')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data?.promoCodes || [];
        setPromoCodes(list.filter((p) => p.isActive));
      })
      .catch(() => setPromoCodes([]));
  }, []);

  const filteredUsers = users.filter((u) =>
    !search ||
    u.username?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase()),
  );

  const toggleUser = (id) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!subject.trim()) return setError('Subject is required.');
    const messageText = message.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
    if (!messageText && !/<img\b/i.test(message)) return setError('Message body is required.');
    if (target === 'individual' && selectedUserIds.length === 0)
      return setError('Select at least one recipient.');

    setSubmitting(true);
    try {
      const { data } = await api.post('/admin/email-users', {
        target,
        emailType,
        userIds: target === 'individual' ? selectedUserIds : undefined,
        subject: subject.trim(),
        messageHtml: message,
        promoCode: promoCode.trim() || undefined,
      });
      setResult(data);
      // Reset form on success
      setSubject('');
      setMessage('');
      setPromoCode('');
      setSelectedUserIds([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send emails. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreview = async () => {
    setPreviewError('');
    setPreviewing(true);
    try {
      const selectedUser = target === 'individual'
        ? users.find((user) => user._id === selectedUserIds[0])
        : null;
      const accountType = selectedUser?.accountType || previewAccountType;
      const { data } = await api.post('/admin/email-users/preview', {
        emailType,
        subject,
        messageHtml: message,
        promoCode: promoCode.trim() || undefined,
        username: selectedUser?.username || 'there',
        accountType,
      });
      setPreview(data);
    } catch (previewRequestError) {
      setPreviewError(previewRequestError.response?.data?.error || 'Failed to generate preview.');
    } finally {
      setPreviewing(false);
    }
  };

  const recipientCount =
    target === 'all'
      ? users.length
      : selectedUserIds.length;

  return (
    <div className="space-y-6 pb-10 max-w-3xl">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-white">Email Users</h2>
        <p className="text-sm text-neutral-400 mt-0.5">
          Compose and send a custom email to all users or specific individuals.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">

        {/* Target selector */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-4">
          <p className="text-sm font-medium text-white">Recipients</p>

          <div className="grid grid-cols-2 gap-3">
            {[
              { value: 'all',        label: 'All Users',        icon: Users,  desc: `${users.length} users` },
              { value: 'individual', label: 'Individual Users', icon: User,   desc: `${selectedUserIds.length} selected` },
            ].map(({ value, label, icon: Icon, desc }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTarget(value)}
                className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                  target === value
                    ? 'border-pink-500/60 bg-pink-500/10 text-white'
                    : 'border-neutral-700 bg-neutral-800/50 text-neutral-400 hover:border-neutral-600 hover:text-white'
                }`}
              >
                <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  target === value ? 'bg-pink-500/20' : 'bg-neutral-700/50'
                }`}>
                  <Icon size={16} className={target === value ? 'text-pink-400' : ''} />
                </span>
                <div>
                  <p className="text-sm font-medium leading-tight">{label}</p>
                  <p className="text-xs text-neutral-500 mt-0.5">{desc}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Individual user picker */}
          {target === 'individual' && (
            <div className="space-y-3">

              {/* Selected chips */}
              {selectedUserIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedUserIds.map((id) => {
                    const u = users.find((x) => x._id === id);
                    if (!u) return null;
                    return (
                      <span
                        key={id}
                        className="flex items-center gap-1.5 bg-pink-500/15 border border-pink-500/30 text-pink-300 text-xs px-2.5 py-1 rounded-full"
                      >
                        {u.username}
                        <button
                          type="button"
                          onClick={() => toggleUser(id)}
                          className="hover:text-white transition-colors ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedUserIds([])}
                    className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors px-1"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Search + list */}
              <div className="bg-neutral-800 border border-neutral-700 rounded-xl overflow-hidden">
                {/* Search bar */}
                <div className="flex items-center gap-2 px-3 py-2.5 border-b border-neutral-700">
                  <Search size={13} className="text-neutral-500 shrink-0" />
                  <input
                    type="text"
                    placeholder="Search by username or email…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-neutral-500 hover:text-neutral-300 transition-colors text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* User list — always visible */}
                <div className="max-h-64 overflow-y-auto divide-y divide-neutral-700/50">
                  {usersLoading ? (
                    <BrandLoader size="sm" tone="dark" />
                  ) : filteredUsers.length === 0 ? (
                    <p className="text-center text-sm text-neutral-500 py-10">No users found</p>
                  ) : (
                    filteredUsers.map((u) => {
                      const checked = selectedUserIds.includes(u._id);
                      return (
                        <button
                          key={u._id}
                          type="button"
                          onClick={() => toggleUser(u._id)}
                          className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                            checked
                              ? 'bg-pink-500/10 hover:bg-pink-500/15'
                              : 'hover:bg-neutral-700/40'
                          }`}
                        >
                          {u.profilePic ? (
                            <img src={u.profilePic} alt="" className="h-8 w-8 rounded-full object-cover shrink-0" />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-neutral-700 shrink-0 flex items-center justify-center text-xs text-neutral-400 font-semibold">
                              {u.username?.[0]?.toUpperCase() || '?'}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-medium truncate ${checked ? 'text-pink-300' : 'text-white'}`}>
                              {u.username}
                            </p>
                            <p className="text-xs text-neutral-500 truncate">{u.email}</p>
                          </div>
                          <div className={`h-5 w-5 rounded-md border shrink-0 flex items-center justify-center transition-all ${
                            checked ? 'bg-pink-500 border-pink-500' : 'border-neutral-600'
                          }`}>
                            {checked && (
                              <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                                <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                              </svg>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Footer: select all / count */}
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-neutral-700 bg-neutral-900/40">
                  <button
                    type="button"
                    onClick={() => setSelectedUserIds(filteredUsers.map((u) => u._id))}
                    className="text-xs text-pink-400 hover:text-pink-300 transition-colors"
                  >
                    Select all {search ? 'filtered' : ''}
                  </button>
                  <span className="text-xs text-neutral-600">
                    {selectedUserIds.length} / {users.length} selected
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Email content */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-4">
          <p className="text-sm font-medium text-white">Email Content</p>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-neutral-400">Email type</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                {
                  value: 'normal',
                  label: 'Normal email',
                  description: 'Uses recipients’ account-engagement email preference.',
                },
                {
                  value: 'promotional',
                  label: 'Promotional email',
                  description: 'Uses recipients’ promotional email preference.',
                },
              ].map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${
                    emailType === option.value
                      ? 'border-pink-500/60 bg-pink-500/10'
                      : 'border-neutral-700 bg-neutral-800/50 hover:border-neutral-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="emailType"
                    value={option.value}
                    checked={emailType === option.value}
                    onChange={() => setEmailType(option.value)}
                    className="mt-1 accent-pink-500"
                  />
                  <span>
                    <span className="block text-sm font-medium text-white">{option.label}</span>
                    <span className="mt-0.5 block text-xs text-neutral-500">{option.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Subject */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-400 flex items-center gap-1.5">
              <Mail size={12} />
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Important Update from TopEscortNetwork"
              maxLength={150}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-pink-500/60 transition-colors"
            />
          </div>

          {/* Message body */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-400">Message</label>
            <RichTextEditor value={message} onChange={setMessage} />
            <p className="text-xs text-neutral-600">Use the toolbar to format text, headings, lists, and links.</p>
          </div>

        </div>

        {/* Optional promo code */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-white flex items-center gap-1.5">
                <Tag size={14} className="text-violet-400" />
                Promo Code
                <span className="text-xs text-neutral-600 font-normal ml-1">optional</span>
              </p>
              <p className="text-xs text-neutral-500 mt-0.5">Attach a promo code — it will appear highlighted in the email.</p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="e.g. SUMMER25"
              maxLength={30}
              className="flex-1 bg-neutral-800 border border-neutral-700 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-violet-500/60 transition-colors font-mono uppercase tracking-wide"
            />
            {promoCodes.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPromoPickerOpen((v) => !v)}
                  className="h-full px-4 bg-neutral-800 border border-neutral-700 rounded-xl text-sm text-neutral-400 hover:text-white hover:border-neutral-500 transition-colors flex items-center gap-1.5"
                >
                  Pick
                  <ChevronDown size={12} className={`transition-transform ${promoPickerOpen ? 'rotate-180' : ''}`} />
                </button>
                {promoPickerOpen && (
                  <div className="absolute right-0 top-full mt-1 w-56 bg-neutral-800 border border-neutral-700 rounded-xl overflow-hidden shadow-xl z-10">
                    {promoCodes.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => { setPromoCode(p.code); setPromoPickerOpen(false); }}
                        className="w-full flex items-center justify-between px-4 py-3 hover:bg-neutral-700 transition-colors text-left"
                      >
                        <span className="text-sm font-mono text-white font-semibold">{p.code}</span>
                        <span className="text-xs text-neutral-500">{p.durationDays}d</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl px-4 py-3 text-sm">
            <XCircle size={16} className="shrink-0" />
            {error}
          </div>
        )}

        {/* Success result */}
        {result && (
          <div
            className={`flex items-start gap-3 rounded-xl px-4 py-4 border ${
              result.sent === 0
                ? 'bg-red-500/10 border-red-500/30'
                : 'bg-emerald-500/10 border-emerald-500/30'
            }`}
          >
            {result.sent === 0 ? (
              <XCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${result.sent === 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                {result.sent === 0 ? 'No emails were sent' : 'Emails sent!'}
              </p>
              <p className="text-sm text-neutral-300/70 mt-0.5">
                {result.sent} sent successfully
                {result.skipped > 0 && `, ${result.skipped} skipped (email settings or recipient preferences)`}
                {result.failed > 0 && `, ${result.failed} failed`}
                {' '}out of {result.total} recipient{result.total !== 1 ? 's' : ''}.
              </p>
              {result.errors?.map((reason) => (
                <p key={reason} className="mt-1 break-words text-xs text-red-300/80">{reason}</p>
              ))}
            </div>
          </div>
        )}

        {/* Submit */}
        <div className="flex items-center justify-between pt-1">
          <p className="text-sm text-neutral-500">
            {recipientCount > 0
              ? `Sending to ${recipientCount} recipient${recipientCount !== 1 ? 's' : ''}`
              : 'No recipients selected'}
          </p>
          <div className="flex items-center gap-2">
            {target === 'all' && (
              <select
                aria-label="Preview recipient account type"
                value={previewAccountType}
                onChange={(event) => setPreviewAccountType(event.target.value)}
                className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-xs text-neutral-300 focus:border-pink-500/60 focus:outline-none"
              >
                <option value="provider">Provider preview</option>
                <option value="client">Client preview</option>
              </select>
            )}
            <button
              type="button"
              onClick={handlePreview}
              disabled={previewing}
              className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2.5 text-sm font-medium text-neutral-200 transition-colors hover:border-neutral-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {previewing ? <Loader2 size={15} className="animate-spin" /> : <Eye size={15} />}
              {previewing ? 'Preparing…' : 'Preview'}
            </button>
            <button
              type="submit"
              disabled={submitting || recipientCount === 0}
              className="flex items-center gap-2 bg-pink-600 hover:bg-pink-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
            >
              {submitting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              {submitting ? 'Sending…' : 'Send Email'}
            </button>
          </div>
        </div>
      </form>

      {previewError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400" role="alert">
          <XCircle size={16} className="shrink-0" />
          {previewError}
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-preview-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-900 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-800 px-5 py-4">
              <div className="min-w-0">
                <h2 id="email-preview-title" className="text-sm font-semibold text-white">Email preview</h2>
                <p className="mt-1 truncate text-xs text-neutral-400">
                  Subject: <span className="text-neutral-200">{preview.subject}</span>
                </p>
                <p className="mt-1 text-[11px] text-neutral-500">
                  {preview.emailType === 'promotional' ? 'Promotional email' : 'Normal email'} · {preview.accountType} settings link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg p-2 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
                aria-label="Close email preview"
              >
                <X size={18} />
              </button>
            </div>
            <iframe
              title="Email content preview"
              sandbox=""
              srcDoc={`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px;background:#f3f4f6;">${preview.html}</body></html>`}
              className="min-h-[65vh] w-full flex-1 bg-gray-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
