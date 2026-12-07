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

  const [{ data: members }, { data: studentProfiles }, { data: trainerProfiles }, { data: batches }, { data: exams }, { data: results }, { data: settings }, { data: certificates }] =
    await Promise.all([
      orgId
        ? supabase
            .from('organization_members')
            .select('id, organization_id, user_id, status, joined_at, profiles(full_name, email, phone), roles(code, name)')
            .eq('organization_id', orgId)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      orgId ? supabase.from('student_profiles').select('*').eq('organization_id', orgId) : Promise.resolve({ data: [] }),
      orgId ? supabase.from('trainer_profiles').select('*').eq('organization_id', orgId) : Promise.resolve({ data: [] }),
      orgId
        ? supabase
            .from('batches')
            .select('id, organization_id, name, code, description, status, institution_name, course_degree, department, branch, semester_year, academic_session, starts_on, ends_on, batch_members(id, user_id, member_role, profiles(full_name, email))')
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
      orgId
        ? supabase.from('certificates').select('id, certificate_code, status, grade, issued_at, exams(title), profiles!certificates_user_id_fkey(full_name, email)').eq('organization_id', orgId).order('issued_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] }),
    ]);

  const studentMap = new Map((studentProfiles ?? []).map((sp) => [sp.user_id, sp]));
  const trainerMap = new Map((trainerProfiles ?? []).map((tp) => [tp.user_id, tp]));

  const initialMembers: OrgMemberItem[] = (members ?? []).map((m) => {
    const profile = m.profiles as unknown as { full_name?: string; email?: string; phone?: string | null } | null;
    const role = m.roles as unknown as { code?: string; name?: string } | null;
    return {
      id: m.id,
      organizationId: m.organization_id,
      userId: m.user_id,
      status: m.status,
      joinedAt: m.joined_at,
      fullName: profile?.full_name ?? '',
      email: profile?.email ?? '',
      phone: profile?.phone ?? '',
      roleCode: role?.code ?? 'student',
      roleName: role?.name ?? 'Student',
      studentProfile: studentMap.get(m.user_id) ?? null,
      trainerProfile: trainerMap.get(m.user_id) ?? null,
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
      institutionName: b.institution_name,
      courseDegree: b.course_degree,
      department: b.department,
      branch: b.branch,
      semesterYear: b.semester_year,
      academicSession: b.academic_session,
      startsOn: b.starts_on,
      endsOn: b.ends_on,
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
      initialCertificates={(certificates ?? []) as never}
    />
  );
}
