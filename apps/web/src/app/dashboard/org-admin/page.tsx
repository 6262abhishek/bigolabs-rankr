import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  OrgAdminDashboardClient,
  type OrgBatchItem,
  type OrgMemberItem,
} from './OrgAdminDashboardClient';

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

  const [{ data: members }, { data: batches }, { data: exams }, { data: results }, { data: settings }] =
    await Promise.all([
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
        ? supabase.from('exams').select('id, title, duration_minutes, total_marks, status, results_published').eq('organization_id', orgId).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      orgId
        ? supabase.from('results').select('id, total_score, max_score, percentage, status, exams(title), profiles(full_name, email)').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      orgId
        ? supabase.from('organization_settings').select('*').eq('organization_id', orgId).maybeSingle()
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

  return (
    <OrgAdminDashboardClient
      userEmail={user.email ?? ''}
      organizationId={orgId}
      initialMembers={initialMembers}
      initialBatches={initialBatches}
      initialExams={exams ?? []}
      initialResults={(results ?? []) as never}
      initialSettings={settings}
    />
  );
}
