import { redirect } from 'next/navigation';
import { BookOpen, ClipboardCheck, Eye, Layers, PlusCircle, Users } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { StatCard } from '@/components/StatCard';
import { createClient } from '@/lib/supabase/server';
import { TrainerWorkspaceClient } from './TrainerWorkspaceClient';

export default async function TrainerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [{ data: memberships }, { data: batches }, { data: questions }, { data: exams }, { data: events }] =
    await Promise.all([
      supabase.from('organization_members').select('organization_id, organizations(name)').eq('user_id', user.id),
      supabase.from('batches').select('*').order('created_at', { ascending: false }),
      supabase.from('questions').select('*').order('created_at', { ascending: false }),
      supabase.from('exams').select('*').order('created_at', { ascending: false }),
      supabase.from('proctoring_events').select('*').order('occurred_at', { ascending: false }).limit(20),
    ]);

  const orgId = memberships?.[0]?.organization_id ?? null;

  const navItems = [
    { label: 'Overview', href: '/dashboard/trainer', icon: <Layers className="h-4 w-4" /> },
    { label: 'Question Bank', href: '#questions', icon: <BookOpen className="h-4 w-4" /> },
    { label: 'Create Exam', href: '#exams', icon: <PlusCircle className="h-4 w-4" /> },
    { label: 'Live Monitoring', href: '#monitoring', icon: <Eye className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      title="Trainer Studio"
      roleLabel="Trainer"
      userEmail={user.email ?? ''}
      navItems={navItems}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Batches"
          value={(batches ?? []).length}
          hint="Assigned cohorts"
          tone="blue"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Question Bank"
          value={(questions ?? []).length}
          hint="Coding challenges"
          tone="indigo"
          icon={<BookOpen className="h-5 w-5" />}
        />
        <StatCard
          label="Examinations"
          value={(exams ?? []).length}
          hint="Scheduled & active"
          tone="emerald"
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Proctoring Events"
          value={(events ?? []).length}
          hint="Timeline flags"
          tone="amber"
          icon={<Eye className="h-5 w-5" />}
        />
      </div>

      <TrainerWorkspaceClient
        organizationId={orgId}
        initialQuestions={questions ?? []}
        initialExams={exams ?? []}
        initialBatches={batches ?? []}
        initialEvents={events ?? []}
      />
    </DashboardShell>
  );
}
