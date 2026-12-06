import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SuperAdminDashboardClient } from './SuperAdminDashboardClient';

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

  const [
    { data: orgs },
    { data: profiles },
    { data: orgAdmins },
    { data: exams },
    { data: subscriptions },
    { data: auditLogs },
    { data: releases },
  ] = await Promise.all([
    supabase.from('organizations').select('*').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, email, full_name, is_active, is_super_admin, created_at').order('created_at', { ascending: false }).limit(100),
    supabase.from('organization_members').select('id, status, profiles(full_name, email), organizations(name), roles!inner(code)').eq('roles.code', 'org_admin'),
    supabase.from('exams').select('id, status, title, total_marks'),
    supabase.from('subscriptions').select('*, organizations(name)'),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('application_releases').select('*').order('published_at', { ascending: false }),
  ]);

  return (
    <SuperAdminDashboardClient
      userEmail={user.email ?? ''}
      initialOrgs={orgs ?? []}
      initialProfiles={profiles ?? []}
      initialOrgAdmins={(orgAdmins ?? []) as never}
      initialExams={exams ?? []}
      initialSubscriptions={(subscriptions ?? []) as never}
      initialAuditLogs={auditLogs ?? []}
      initialReleases={releases ?? []}
    />
  );
}
