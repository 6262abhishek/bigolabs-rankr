import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { StudentDashboardClient } from './StudentDashboardClient';

export default async function StudentDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/auth/login');

  const [{ data: profile }, { data: exams }, { data: sessions }, { data: results }, { data: certificates }, { data: notifications }, { data: releases }] =
    await Promise.all([
      supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
      supabase.from('exams').select('*').order('starts_at', { ascending: true }),
      supabase.from('exam_sessions').select('*').eq('user_id', user.id),
      supabase.from('results').select('*, exams(title)').eq('user_id', user.id).eq('status', 'published'),
      supabase.from('certificates').select('*, exams(title)').eq('user_id', user.id),
      supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('application_releases').select('*').eq('is_latest', true),
    ]);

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

  return (
    <StudentDashboardClient
      userEmail={user.email ?? ''}
      fullName={profile?.full_name ?? ''}
      exams={exams ?? []}
      sessions={sessions ?? []}
      results={(results ?? []) as never}
      certificates={(certificates ?? []) as never}
      notifications={notifications ?? []}
      releaseDownloads={releaseDownloads}
    />
  );
}
