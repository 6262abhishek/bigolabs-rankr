import { redirect } from 'next/navigation';
import { Activity, Building2, CreditCard, Package, Shield, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { StatCard } from '@/components/StatCard';
import { createClient } from '@/lib/supabase/server';
import { SuperAdminOrgsClient } from './SuperAdminOrgsClient';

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
      title="Platform Control Center"
      roleLabel="Super Admin"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Organizations"
          value={(orgs ?? []).length}
          hint="Multi-tenant SaaS orgs"
          tone="blue"
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          label="Registered Users"
          value={(profiles ?? []).length}
          hint="Active accounts"
          tone="indigo"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Total Exams"
          value={(exams ?? []).length}
          hint="Across all tenants"
          tone="emerald"
          icon={<Activity className="h-5 w-5" />}
        />
        <StatCard
          label="Desktop Releases"
          value={(releases ?? []).length}
          hint="Win / macOS / Linux"
          tone="amber"
          icon={<Package className="h-5 w-5" />}
        />
      </div>

      <SuperAdminOrgsClient initialOrgs={orgs ?? []} />

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section
          id="subscriptions"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <CreditCard className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold tracking-tight">Subscriptions</h2>
          </div>
          <div className="mt-4 space-y-2.5">
            {(subscriptions ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No active subscriptions.</p>
            ) : (
              (subscriptions ?? []).map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <span className="font-medium">
                    {(sub.organizations as { name?: string } | null)?.name}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold uppercase text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800">
                    {sub.plan_code}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section
          id="audit"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <Shield className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold tracking-tight">Recent Security Audit Logs</h2>
          </div>
          <div className="mt-4 space-y-2.5">
            {(auditLogs ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded yet.</p>
            ) : (
              (auditLogs ?? []).map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{log.action}</div>
                  <div className="mt-0.5 text-slate-500">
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
