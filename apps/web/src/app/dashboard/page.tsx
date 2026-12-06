import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function DashboardRouterPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_super_admin')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.is_super_admin) {
    redirect('/dashboard/super-admin');
  }

  const { data: memberships } = await supabase
    .from('organization_members')
    .select('roles(code)')
    .eq('user_id', user.id)
    .eq('status', 'active');

  const roleCodes = (memberships ?? []).map(
    (m: Record<string, unknown>) => (m.roles as { code?: string } | null)?.code ?? 'student',
  );

  if (roleCodes.includes('org_admin')) {
    redirect('/dashboard/org-admin');
  }
  if (roleCodes.includes('trainer')) {
    redirect('/dashboard/trainer');
  }

  redirect('/dashboard/student');
}
