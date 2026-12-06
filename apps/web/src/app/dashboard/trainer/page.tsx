import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { TrainerDashboardClient } from './TrainerDashboardClient';

export default async function TrainerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [
    { data: profile },
    { data: trainerProfile },
    { data: memberships },
    { data: batchMemberships },
    { data: batches },
    { data: questions },
    { data: exams },
    { data: events },
    { data: submissions },
    { data: results },
  ] = await Promise.all([
    supabase.from('profiles').select('full_name, phone, avatar_path').eq('id', user.id).maybeSingle(),
    supabase.from('trainer_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('organization_members').select('organization_id, organizations(name, org_type)').eq('user_id', user.id).eq('status', 'active'),
    supabase.from('batch_members').select('member_role, batches(name, code)').eq('user_id', user.id),
    supabase.from('batches').select('*, batch_members(id, member_role)').order('created_at', { ascending: false }),
    supabase.from('questions').select('*, question_versions(*), test_cases(*)').order('created_at', { ascending: false }),
    supabase.from('exams').select('*').order('created_at', { ascending: false }),
    supabase.from('proctoring_events').select('*').order('occurred_at', { ascending: false }).limit(25),
    supabase.from('code_submissions').select('id, language, submission_type, status, created_at, questions(title), profiles(full_name, email)').order('created_at', { ascending: false }).limit(25),
    supabase.from('results').select('id, total_score, max_score, percentage, rank, status, exams(title), profiles(full_name, email)').order('created_at', { ascending: false }).limit(50),
  ]);

  let avatarUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data: signedAvatar } = await supabase.storage
      .from('profile-images')
      .createSignedUrl(profile.avatar_path, 3600);
    avatarUrl = signedAvatar?.signedUrl ?? null;
  }

  const orgId = memberships?.[0]?.organization_id ?? null;
  const organizations = (memberships ?? [])
    .map((m) => m.organizations as unknown as { name: string; org_type: string } | null)
    .filter(Boolean)
    .map((o) => ({ name: o!.name, orgType: o!.org_type }));

  const trainerBatches = (batchMemberships ?? [])
    .map((bm) => ({ role: bm.member_role, batch: bm.batches as unknown as { name: string; code: string } | null }))
    .filter((b) => b.batch)
    .map((b) => ({ name: b.batch!.name, code: b.batch!.code, role: b.role }));

  const { data: studentMembers } = orgId
    ? await supabase
        .from('organization_members')
        .select('id, status, profiles(full_name, email), roles!inner(code)')
        .eq('organization_id', orgId)
        .eq('roles.code', 'student')
    : { data: [] };

  const initialStudents = (studentMembers ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name?: string; email?: string } | null;
    return { id: m.id, fullName: p?.full_name ?? '', email: p?.email ?? '', status: m.status };
  });

  return (
    <TrainerDashboardClient
      userId={user.id}
      userEmail={user.email ?? ''}
      fullName={profile?.full_name ?? ''}
      phone={profile?.phone ?? ''}
      avatarUrl={avatarUrl}
      trainerProfile={trainerProfile ?? null}
      organizations={organizations}
      trainerBatches={trainerBatches}
      organizationId={orgId}
      initialQuestions={(questions ?? []) as never}
      initialExams={exams ?? []}
      initialBatches={(batches ?? []) as never}
      initialEvents={events ?? []}
      initialStudents={initialStudents}
      initialSubmissions={(submissions ?? []) as never}
      initialResults={(results ?? []) as never}
    />
  );
}
