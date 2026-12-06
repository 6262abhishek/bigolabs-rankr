import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { TrainerDashboardClient } from './TrainerDashboardClient';

export default async function TrainerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [{ data: memberships }, { data: batches }, { data: questions }, { data: exams }, { data: events }, { data: submissions }, { data: results }] =
    await Promise.all([
      supabase.from('organization_members').select('organization_id').eq('user_id', user.id),
      supabase.from('batches').select('*').order('created_at', { ascending: false }),
      supabase.from('questions').select('*').order('created_at', { ascending: false }),
      supabase.from('exams').select('*').order('created_at', { ascending: false }),
      supabase.from('proctoring_events').select('*').order('occurred_at', { ascending: false }).limit(25),
      supabase.from('code_submissions').select('id, language, submission_type, status, created_at, questions(title), profiles(full_name, email)').order('created_at', { ascending: false }).limit(25),
      supabase.from('results').select('id, total_score, max_score, percentage, rank, status, exams(title), profiles(full_name, email)').order('created_at', { ascending: false }).limit(50),
    ]);

  const orgId = memberships?.[0]?.organization_id ?? null;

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
      userEmail={user.email ?? ''}
      organizationId={orgId}
      initialQuestions={questions ?? []}
      initialExams={exams ?? []}
      initialBatches={batches ?? []}
      initialEvents={events ?? []}
      initialStudents={initialStudents}
      initialSubmissions={(submissions ?? []) as never}
      initialResults={(results ?? []) as never}
    />
  );
}
