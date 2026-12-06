'use client';

import { useState } from 'react';
import { Building2, CheckCircle2, Layers, Laptop, Upload, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export function ProfileSettingsCard({
  userId,
  email,
  roleLabel,
  initialFullName,
  initialPhone,
  initialAvatarUrl,
  organizations = [],
  batches = [],
  devices = [],
  stats = [],
}: {
  userId: string;
  email: string;
  roleLabel: string;
  initialFullName: string;
  initialPhone: string;
  initialAvatarUrl?: string | null;
  organizations?: Array<{ name: string; orgType: string }>;
  batches?: Array<{ name: string; code: string; role: string }>;
  devices?: Array<{ id: string; osPlatform: string; osVersion: string; appVersion: string; lastVerifiedAt: string }>;
  stats?: Array<{ label: string; value: string | number }>;
}) {
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl ?? null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), phone: phone.trim() || null })
      .eq('id', userId);

    setSaving(false);
    if (error) {
      setNotice({ type: 'error', text: error.message });
      return;
    }
    setNotice({ type: 'success', text: 'Profile updated successfully.' });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Avatar image must be under 2 MB.' });
      return;
    }

    setUploading(true);
    setNotice(null);
    const supabase = createClient();
    const ext = file.name.split('.').pop() || 'png';
    const path = `${userId}/avatar.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('profile-images')
      .upload(path, file, { upsert: true });

    if (upErr) {
      setUploading(false);
      setNotice({ type: 'error', text: upErr.message });
      return;
    }

    await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
    const { data: signed } = await supabase.storage
      .from('profile-images')
      .createSignedUrl(path, 3600);

    if (signed?.signedUrl) setAvatarUrl(signed.signedUrl);
    setUploading(false);
    setNotice({ type: 'success', text: 'Profile photo uploaded.' });
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Editable Profile Card */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
            <div className="flex items-center gap-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || email}
                  className="h-16 w-16 rounded-2xl object-cover ring-2 ring-blue-100 dark:ring-blue-900"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 text-xl font-bold text-white">
                  {(fullName?.[0] ?? email?.[0] ?? 'U').toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold">{fullName || 'Unnamed User'}</h2>
                <p className="text-xs text-slate-500">{email}</p>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <User className="h-3 w-3" />
                  {roleLabel}
                </span>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5 text-blue-600" />
              {uploading ? 'Uploading...' : 'Upload Photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-500">Email (Verified)</label>
              <input
                type="email"
                disabled
                value={email}
                className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/60"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Summary & Memberships */}
        <div className="space-y-6">
          {stats.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h3 className="text-sm font-bold">Activity Summary</h3>
              <div className="mt-3 space-y-2.5">
                {stats.map((s) => (
                  <div key={s.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">{s.label}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{s.value}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold">Organizations</h3>
            </div>
            <div className="mt-3 space-y-2">
              {organizations.length === 0 ? (
                <p className="text-xs text-slate-500">No organization memberships.</p>
              ) : (
                organizations.map((o) => (
                  <div key={o.name} className="rounded-xl border border-slate-200/80 p-2.5 text-xs dark:border-slate-800">
                    <div className="font-semibold">{o.name}</div>
                    <div className="text-slate-500 capitalize">{o.orgType.replace('_', ' ')}</div>
                  </div>
                ))
              )}
            </div>
          </section>

          {batches.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold">Enrolled Batches</h3>
              </div>
              <div className="mt-3 space-y-2">
                {batches.map((b) => (
                  <div key={b.code} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-2.5 text-xs dark:border-slate-800">
                    <span className="font-semibold">{b.name}</span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {b.code}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {devices.length > 0 && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-bold">Registered Examination Devices</h3>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {devices.map((d) => (
              <div key={d.id} className="rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800">
                <div className="font-semibold uppercase">{d.osPlatform} {d.osVersion}</div>
                <div className="text-slate-500">App v{d.appVersion || '0.1.0'} • Verified {new Date(d.lastVerifiedAt).toLocaleDateString()}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
