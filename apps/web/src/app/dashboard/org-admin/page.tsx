import { redirect } from 'next/navigation';
import { Building2, ClipboardList, Settings, ShieldAlert, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { createClient } from '@/lib/supabase/server';
import { OrgAdminWorkspaceClient, type OrgBatchItem, type OrgMemberItem } from './OrgAdminWorkspaceClient';

export default async function OrgAdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const { data: myMembership } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  const orgId = myMembership?.organization_id ?? null;

  const [{ data: members }, { data: batches }, { data: exams }, { data: settings }] = await Promise.all([
    orgId
      ? supabase
          .from('organization_members')
          .select('id, organization_id, user_id, status, joined_at, profiles(full_name, email), roles(code, name)')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    orgId
      ? supabase
          .from('batches')
          .select('id, organization_id, name, code, description, status, batch_members(id, user_id, member_role, profiles(full_name, email))')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    orgId
      ? supabase.from('exams').select('id').eq('organization_id', orgId)
      : Promise.resolve({ data: [] }),
    orgId
      ? supabase.from('organization_settings').select('default_proctoring_enabled').eq('organization_id', orgId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const initialMembers: OrgMemberItem[] = (members ?? []).map((m) => {
    const profile = m.profiles as unknown as { full_name?: string; email?: string } | null;
    const role = m.roles as unknown as { code?: string; name?: string } | null;
    return {
      id: m.id,
      organizationId: m.organization_id,
      userId: m.user_id,
      status: m.status,
      joinedAt: m.joined_at,
      fullName: profile?.full_name ?? '',
      email: profile?.email ?? '',
      roleCode: role?.code ?? 'student',
      roleName: role?.name ?? 'Student',
    };
  });

  const initialBatches: OrgBatchItem[] = (batches ?? []).map((b) => {
    const bmList = (b.batch_members ?? []) as unknown as Array<{
      id: string;
      user_id: string;
      member_role: string;
      profiles: { full_name?: string; email?: string } | null;
    }>;
    return {
      id: b.id,
      organizationId: b.organization_id,
      name: b.name,
      code: b.code,
      description: b.description,
      status: b.status,
      members: bmList.map((bm) => ({
        id: bm.id,
        userId: bm.user_id,
        memberRole: bm.member_role,
        fullName: bm.profiles?.full_name ?? '',
        email: bm.profiles?.email ?? '',
      })),
    };
  });

  const navItems = [
    { label: 'Org Overview', href: '/dashboard/org-admin', icon: <Building2 className="h-4 w-4" /> },
    { label: 'Members', href: '#members', icon: <Users className="h-4 w-4" /> },
    { label: 'Batches', href: '#exams', icon: <ClipboardList className="h-4 w-4" /> },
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
          { label: 'Organization Members', value: initialMembers.length, icon: <Users className="h-5 w-5 text-blue-600" /> },
          { label: 'Active Batches', value: initialBatches.length, icon: <Building2 className="h-5 w-5 text-indigo-600" /> },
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

      <OrgAdminWorkspaceClient
        organizationId={orgId}
        initialMembers={initialMembers}
        initialBatches={initialBatches}
      />
    </DashboardShell>
  );
}
