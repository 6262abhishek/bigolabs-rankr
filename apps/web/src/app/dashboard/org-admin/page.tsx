import { redirect } from 'next/navigation';
import { Building2, ClipboardList, Settings, ShieldAlert, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { createClient } from '@/lib/supabase/server';

export default async function OrgAdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [{ data: members }, { data: batches }, { data: exams }, { data: settings }] = await Promise.all([
    supabase.from('organization_members').select('*, profiles(full_name, email), roles(name, code)'),
    supabase.from('batches').select('*').order('created_at', { ascending: false }),
    supabase.from('exams').select('*').order('created_at', { ascending: false }),
    supabase.from('organization_settings').select('*').maybeSingle(),
  ]);

  const navItems = [
    { label: 'Org Overview', href: '/dashboard/org-admin', icon: <Building2 className="h-4 w-4" /> },
    { label: 'Members', href: '#members', icon: <Users className="h-4 w-4" /> },
    { label: 'Exams & Batches', href: '#exams', icon: <ClipboardList className="h-4 w-4" /> },
    { label: 'Settings', href: '#settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      title="Organization Admin Dashboard"
      roleLabel="Org Admin"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Organization Members', value: (members ?? []).length, icon: <Users className="h-5 w-5 text-blue-600" /> },
          { label: 'Active Batches', value: (batches ?? []).length, icon: <Building2 className="h-5 w-5 text-indigo-600" /> },
          { label: 'Scheduled Exams', value: (exams ?? []).length, icon: <ClipboardList className="h-5 w-5 text-emerald-600" /> },
          { label: 'Proctoring Default', value: settings?.default_proctoring_enabled ? 'Enabled' : 'Custom', icon: <ShieldAlert className="h-5 w-5 text-amber-500" /> },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{s.label}</span>
              {s.icon}
            </div>
            <div className="mt-2 text-2xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      <section id="members" className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-base font-semibold">Trainers &amp; Students</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 pr-4">Email</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(members ?? []).map((m) => {
                const profile = m.profiles as { full_name?: string; email?: string } | null;
                const role = m.roles as { name?: string } | null;
                return (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium">{profile?.full_name || '—'}</td>
                    <td className="py-3 pr-4 text-slate-500">{profile?.email}</td>
                    <td className="py-3 pr-4">{role?.name}</td>
                    <td className="py-3">
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {m.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
