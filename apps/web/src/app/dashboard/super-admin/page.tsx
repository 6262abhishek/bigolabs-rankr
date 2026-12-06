import { redirect } from 'next/navigation';
import { Activity, Building2, CreditCard, Package, Shield, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { createClient } from '@/lib/supabase/server';

export default async function SuperAdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_super_admin')
    .eq('id', user.id)
    .single();

  if (!profile?.is_super_admin) {
    redirect('/dashboard');
  }

  const [{ data: orgs }, { data: profiles }, { data: exams }, { data: subscriptions }, { data: auditLogs }, { data: releases }] =
    await Promise.all([
      supabase.from('organizations').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, email, full_name, is_active').limit(20),
      supabase.from('exams').select('id, status'),
      supabase.from('subscriptions').select('*, organizations(name)'),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(15),
      supabase.from('application_releases').select('*').order('published_at', { ascending: false }),
    ]);

  const navItems = [
    { label: 'Platform Overview', href: '/dashboard/super-admin', icon: <Activity className="h-4 w-4" /> },
    { label: 'Organizations', href: '#orgs', icon: <Building2 className="h-4 w-4" /> },
    { label: 'Subscriptions', href: '#subscriptions', icon: <CreditCard className="h-4 w-4" /> },
    { label: 'Desktop Releases', href: '#releases', icon: <Package className="h-4 w-4" /> },
    { label: 'Audit Logs', href: '#audit', icon: <Shield className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      title="Super Admin Platform Control"
      roleLabel="Super Admin"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Organizations', value: (orgs ?? []).length, icon: <Building2 className="h-5 w-5 text-blue-600" /> },
          { label: 'Registered Users', value: (profiles ?? []).length, icon: <Users className="h-5 w-5 text-indigo-600" /> },
          { label: 'Total Exams', value: (exams ?? []).length, icon: <Activity className="h-5 w-5 text-emerald-600" /> },
          { label: 'Desktop Releases', value: (releases ?? []).length, icon: <Package className="h-5 w-5 text-amber-500" /> },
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

      <section id="orgs" className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-base font-semibold">Tenant Organizations</h2>
        <div className="mt-4 space-y-2">
          {(orgs ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No organizations onboarded yet.</p>
          ) : (
            (orgs ?? []).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div>
                  <div className="font-semibold">{o.name}</div>
                  <div className="text-xs text-slate-500">{o.org_type} • /{o.slug}</div>
                </div>
                <span className="rounded bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  {o.status}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section id="subscriptions" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-base font-semibold">Subscriptions</h2>
          <div className="mt-4 space-y-2">
            {(subscriptions ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No active subscriptions.</p>
            ) : (
              (subscriptions ?? []).map((sub) => (
                <div key={sub.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                  <span>{(sub.organizations as { name?: string } | null)?.name}</span>
                  <span className="font-semibold uppercase text-blue-600">{sub.plan_code}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section id="audit" className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-base font-semibold">Recent Security Audit Logs</h2>
          <div className="mt-4 space-y-2">
            {(auditLogs ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded yet.</p>
            ) : (
              (auditLogs ?? []).map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="font-semibold">{log.action}</div>
                  <div className="text-slate-500">
                    {log.resource_type} • {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
