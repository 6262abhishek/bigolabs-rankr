import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { StudentDashboardClient } from './StudentDashboardClient';

export default async function StudentDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [
    { data: profile },
    { data: studentProfile },
    { data: orgMemberships },
    { data: batchMemberships },
    { data: devices },
    { count: submissionCount },
    { data: exams },
    { data: sessions },
    { data: results },
    { data: certificates },
    { data: notifications },
    { data: releases },
  ] = await Promise.all([
    supabase.from('profiles').select('full_name, phone, avatar_path').eq('id', user.id).maybeSingle(),
    supabase.from('student_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('organization_members').select('organizations(name, org_type)').eq('user_id', user.id).eq('status', 'active'),
    supabase.from('batch_members').select('member_role, batches(id, name, code, institution_name, course_degree, department, branch, semester_year, academic_session, starts_on, ends_on)').eq('user_id', user.id),
    supabase.from('device_registrations').select('id, os_platform, os_version, app_version, last_verified_at').eq('user_id', user.id),
    supabase.from('code_submissions').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('exams').select('*').order('starts_at', { ascending: true }),
    supabase.from('exam_sessions').select('*').eq('user_id', user.id),
    supabase.from('results').select('*, exams(title)').eq('user_id', user.id).eq('status', 'published'),
    supabase.from('certificates').select('*, exams(title)').eq('user_id', user.id),
    supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
    supabase.from('application_releases').select('*').eq('is_latest', true),
  ]);

  let avatarUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data: signedAvatar } = await supabase.storage
      .from('profile-images')
      .createSignedUrl(profile.avatar_path, 3600);
    avatarUrl = signedAvatar?.signedUrl ?? null;
  }

  const releaseDownloads = await Promise.all(
    [
      { platform: 'windows', label: 'Windows (.exe)' },
      { platform: 'macos', label: 'macOS (.dmg)' },
      { platform: 'linux', label: 'Linux (.AppImage)' },
    ].map(async (item) => {
      const rel = (releases ?? []).find((r) => r.platform === item.platform);
      if (!rel) return { ...item, url: null as string | null, version: null as string | null };
      if (rel.storage_path.startsWith('http')) {
        return { ...item, url: rel.storage_path, version: rel.version };
      }
      const { data: signed } = await supabase.storage
        .from('application-assets')
        .createSignedUrl(rel.storage_path, 3600);
      return { ...item, url: signed?.signedUrl ?? null, version: rel.version };
    }),
  );

  const organizations = (orgMemberships ?? [])
    .map((m) => m.organizations as unknown as { name: string; org_type: string } | null)
    .filter(Boolean)
    .map((o) => ({ name: o!.name, orgType: o!.org_type }));

  const batches = (batchMemberships ?? [])
    .map((bm) => ({
      role: bm.member_role,
      batch: bm.batches as unknown as {
        id: string;
        name: string;
        code: string;
        institution_name: string | null;
        course_degree: string | null;
        department: string | null;
        branch: string | null;
        semester_year: string | null;
        academic_session: string | null;
        starts_on: string | null;
        ends_on: string | null;
      } | null,
    }))
    .filter((b) => b.batch)
    .map((b) => ({
      id: b.batch!.id,
      name: b.batch!.name,
      code: b.batch!.code,
      role: b.role,
      institutionName: b.batch!.institution_name,
      courseDegree: b.batch!.course_degree,
      department: b.batch!.department,
      branch: b.batch!.branch,
      semesterYear: b.batch!.semester_year,
      academicSession: b.batch!.academic_session,
      startsOn: b.batch!.starts_on,
      endsOn: b.batch!.ends_on,
    }));

  const mappedDevices = (devices ?? []).map((d) => ({
    id: d.id,
    osPlatform: d.os_platform,
    osVersion: d.os_version,
    appVersion: d.app_version,
    lastVerifiedAt: d.last_verified_at,
  }));

  return (
    <StudentDashboardClient
      userId={user.id}
      userEmail={user.email ?? ''}
      fullName={profile?.full_name ?? ''}
      phone={profile?.phone ?? ''}
      avatarUrl={avatarUrl}
      studentProfile={studentProfile ?? null}
      organizations={organizations}
      batches={batches}
      devices={mappedDevices}
      submissionCount={submissionCount ?? 0}
      exams={exams ?? []}
      sessions={sessions ?? []}
      results={(results ?? []) as never}
      certificates={(certificates ?? []) as never}
      notifications={notifications ?? []}
      releaseDownloads={releaseDownloads}
    />
  );
}
