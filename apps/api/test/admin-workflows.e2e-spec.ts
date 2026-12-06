import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@bigolabs/shared';
import { AppModule } from '../src/app.module';
import { SupabaseService } from '../src/supabase/supabase.service';

describe('Super Admin, Org Admin & Trainer Workflows (e2e)', () => {
  let app: INestApplication;
  let admin: SupabaseClient<Database>;
  let baseUrl: string;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';

  const runId = Date.now();
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  let superAdminToken = '';
  let orgAdminToken = '';
  let trainerToken = '';
  let studentToken = '';
  let orgId = '';
  let batchId = '';
  let studentUserId = '';
  let trainerUserId = '';
  let studentMemberId = '';
  let examId = '';

  const loginAs = async (email: string, password: string) => {
    const client = createClient<Database>(supabaseUrl, publishableKey);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    return { userId: data.user!.id, token: data.session!.access_token };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

    admin = app.get(SupabaseService).getAdminClient();

    const saEmail = `superadmin.${runId}@rankr-test.local`;
    const saPass = `RankrSA!${runId}`;
    const { data: saData, error: saErr } = await admin.auth.admin.createUser({
      email: saEmail,
      password: saPass,
      email_confirm: true,
      user_metadata: { full_name: 'Super Admin Test' },
    });
    expect(saErr).toBeNull();
    createdUserIds.push(saData.user!.id);
    await admin.from('profiles').update({ is_super_admin: true }).eq('id', saData.user!.id);
    superAdminToken = (await loginAs(saEmail, saPass)).token;
  }, 60000);

  afterAll(async () => {
    for (const id of createdOrgIds) {
      await admin.from('organizations').delete().eq('id', id);
    }
    const { data: allProfiles } = await admin
      .from('profiles')
      .select('id, email')
      .ilike('email', `%${runId}@rankr-test.local`);
    for (const p of allProfiles ?? []) {
      if (!createdUserIds.includes(p.id)) createdUserIds.push(p.id);
    }
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }
    if (app) await app.close();
  }, 60000);

  it('1. Super Admin creates organization, assigns Org Admin, searches, and updates status', async () => {
    const orgAdminEmail = `orgadmin.${runId}@rankr-test.local`;
    const createRes = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `Test University ${runId}`,
        orgType: 'university',
        contactEmail: `contact.${runId}@rankr-test.local`,
        contactPerson: 'Dr. Mehta',
        contactPhone: '+91 90000 00000',
        address: 'Bengaluru',
        status: 'active',
        adminName: 'Org Admin User',
        adminEmail: orgAdminEmail,
      }),
    });
    expect(createRes.status).toBe(201);
    const org = (await createRes.json()) as { id: string; name: string };
    orgId = org.id;
    createdOrgIds.push(orgId);

    const listRes = await fetch(`${baseUrl}/organizations?search=${runId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as Array<{ id: string }>;
    expect(list.some((o) => o.id === orgId)).toBe(true);

    const patchRes = await fetch(`${baseUrl}/organizations/${orgId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({ status: 'suspended' }),
    });
    expect(patchRes.status).toBe(200);

    // Re-activate for next tests
    await fetch(`${baseUrl}/organizations/${orgId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({ status: 'active' }),
    });

    // Set password for provisioned Org Admin and sign in
    const { data: oaProfile } = await admin.from('profiles').select('id').eq('email', orgAdminEmail).single();
    createdUserIds.push(oaProfile!.id);
    const oaPass = `RankrOA!${runId}`;
    await admin.auth.admin.updateUserById(oaProfile!.id, { password: oaPass });
    orgAdminToken = (await loginAs(orgAdminEmail, oaPass)).token;
  }, 30000);

  it('2. Org Admin creates Batch (prevents duplicates), adds Trainer & Student, assigns to Batch, and toggles status', async () => {
    const batchRes = await fetch(`${baseUrl}/org-admin/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ organizationId: orgId, name: 'CS 2026', code: `CS${runId}` }),
    });
    expect(batchRes.status).toBe(201);
    batchId = ((await batchRes.json()) as { id: string }).id;

    // Duplicate batch code -> 409
    const dupBatchRes = await fetch(`${baseUrl}/org-admin/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ organizationId: orgId, name: 'CS 2026 Dup', code: `CS${runId}` }),
    });
    expect(dupBatchRes.status).toBe(409);

    const trainerEmail = `trainer.${runId}@rankr-test.local`;
    const studentEmail = `student.${runId}@rankr-test.local`;

    const addTrainer = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ organizationId: orgId, email: trainerEmail, fullName: 'Trainer One', roleCode: 'trainer' }),
    });
    expect(addTrainer.status).toBe(201);
    trainerUserId = ((await addTrainer.json()) as { user_id: string }).user_id;

    const addStudent = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ organizationId: orgId, email: studentEmail, fullName: 'Student One', roleCode: 'student' }),
    });
    expect(addStudent.status).toBe(201);
    const sMem = (await addStudent.json()) as { id: string; user_id: string };
    studentMemberId = sMem.id;
    studentUserId = sMem.user_id;

    // Duplicate member -> 409
    const dupStudent = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ organizationId: orgId, email: studentEmail, fullName: 'Student One', roleCode: 'student' }),
    });
    expect(dupStudent.status).toBe(409);

    // Assign trainer & student to batch
    const assignT = await fetch(`${baseUrl}/org-admin/batches/${batchId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ userId: trainerUserId, memberRole: 'trainer' }),
    });
    expect(assignT.status).toBe(201);

    const assignS = await fetch(`${baseUrl}/org-admin/batches/${batchId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ userId: studentUserId, memberRole: 'student' }),
    });
    expect(assignS.status).toBe(201);

    // Deactivate & reactivate student
    const deact = await fetch(`${baseUrl}/org-admin/members/${studentMemberId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ status: 'suspended' }),
    });
    expect(deact.status).toBe(200);
    await fetch(`${baseUrl}/org-admin/members/${studentMemberId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ status: 'active' }),
    });

    // Provision passwords so Trainer & Student can sign in
    const pass = `RankrUser!${runId}`;
    await admin.auth.admin.updateUserById(trainerUserId, { password: pass });
    await admin.auth.admin.updateUserById(studentUserId, { password: pass });
    trainerToken = (await loginAs(trainerEmail, pass)).token;
    studentToken = (await loginAs(studentEmail, pass)).token;

    // Student cannot call Super Admin /organizations -> 403
    const forbiddenOrg = await fetch(`${baseUrl}/organizations`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    expect(forbiddenOrg.status).toBe(403);
  }, 30000);

  it('3. Trainer previews results, publishes results for batch, enforces student visibility & writes audit log', async () => {
    const now = new Date();
    const { data: exam } = await admin
      .from('exams')
      .insert({
        organization_id: orgId,
        created_by: trainerUserId,
        title: `Final Assessment ${runId}`,
        duration_minutes: 60,
        total_marks: 100,
        starts_at: new Date(now.getTime() - 60000).toISOString(),
        ends_at: new Date(now.getTime() + 3600000).toISOString(),
        status: 'active',
      })
      .select('id')
      .single();
    examId = exam!.id;

    await admin.from('exam_assignments').insert({
      exam_id: examId,
      organization_id: orgId,
      batch_id: batchId,
    });

    await admin.from('exam_sessions').insert({
      exam_id: examId,
      organization_id: orgId,
      user_id: studentUserId,
      status: 'submitted',
      started_at: now.toISOString(),
      submitted_at: now.toISOString(),
    });

    // Preview before publishing
    const previewRes = await fetch(`${baseUrl}/results/exams/${examId}/preview?batchId=${batchId}`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(previewRes.status).toBe(200);
    const previewJson = (await previewRes.json()) as { candidates: Array<{ userId: string }> };
    expect(previewJson.candidates.length).toBe(1);

    // Student cannot publish -> 403
    const studPub = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    expect(studPub.status).toBe(403);

    // Trainer publishes
    const pubRes = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({ batchId }),
    });
    expect(pubRes.status).toBe(201);

    // Student now sees result via RLS
    const studentClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${studentToken}` } },
    });
    const { data: studentResults } = await studentClient.from('results').select('*').eq('exam_id', examId);
    expect(studentResults?.length).toBe(1);

    // Audit log recorded
    const { data: logs } = await admin
      .from('audit_logs')
      .select('action')
      .eq('organization_id', orgId)
      .eq('action', 'exam_results_published');
    expect(logs?.length).toBeGreaterThanOrEqual(1);
  }, 30000);
});
