import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@bigolabs/shared';
import { AppModule } from '../src/app.module';
import { SupabaseService } from '../src/supabase/supabase.service';

describe('BIGOLABS RANKR — Supabase, RLS, Auth & API Integration (e2e)', () => {
  let app: INestApplication;
  let admin: SupabaseClient<Database>;
  let baseUrl: string;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';

  const runId = Date.now();
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  let orgAId = '';
  let orgBId = '';
  let trainerAToken = '';
  let studentAToken = '';
  let studentBToken = '';
  let studentAId = '';
  let trainerAId = '';
  let examId = '';
  let questionId = '';
  let sessionId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

    const supabaseService = app.get(SupabaseService);
    admin = supabaseService.getAdminClient();
  }, 30000);

  afterAll(async () => {
    for (const orgId of createdOrgIds) {
      await admin.from('organizations').delete().eq('id', orgId);
    }
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }
    if (app) {
      await app.close();
    }
  }, 30000);

  it('1. Connects to Supabase and verifies seeded roles & 6 private storage buckets', async () => {
    const { data: roles, error: rolesErr } = await admin.from('roles').select('code');
    expect(rolesErr).toBeNull();
    expect((roles ?? []).map((r) => r.code).sort()).toEqual([
      'org_admin',
      'student',
      'super_admin',
      'trainer',
    ]);

    const { data: buckets, error: bucketsErr } = await admin.storage.listBuckets();
    expect(bucketsErr).toBeNull();
    const bucketNames = (buckets ?? []).map((b) => b.name);
    for (const expected of [
      'profile-images',
      'exam-evidence',
      'candidate-recordings',
      'result-reports',
      'certificates',
      'application-assets',
    ]) {
      expect(bucketNames).toContain(expected);
      const b = (buckets ?? []).find((x) => x.name === expected);
      expect(b?.public).toBe(false);
    }
  });

  it('2. Provisions two isolated organizations, users, batch, question (with hidden test case), and exam', async () => {
    const { data: roles } = await admin.from('roles').select('id, code');
    const roleMap = new Map((roles ?? []).map((r) => [r.code, r.id]));

    const createTestUser = async (prefix: string) => {
      const email = `${prefix}.${runId}@rankr-test.local`;
      const password = `RankrTest!${runId}`;
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: prefix },
      });
      expect(error).toBeNull();
      createdUserIds.push(data.user!.id);

      const client = createClient<Database>(supabaseUrl, publishableKey);
      const { data: loginData, error: loginErr } = await client.auth.signInWithPassword({
        email,
        password,
      });
      expect(loginErr).toBeNull();
      return {
        userId: data.user!.id,
        token: loginData.session!.access_token,
      };
    };

    const trainerA = await createTestUser('trainerA');
    const studentA = await createTestUser('studentA');
    const studentB = await createTestUser('studentB');
    trainerAId = trainerA.userId;
    trainerAToken = trainerA.token;
    studentAId = studentA.userId;
    studentAToken = studentA.token;
    studentBToken = studentB.token;

    const { data: orgA } = await admin
      .from('organizations')
      .insert({ name: `Org A ${runId}`, slug: `org-a-${runId}`, org_type: 'university' })
      .select('id')
      .single();
    const { data: orgB } = await admin
      .from('organizations')
      .insert({ name: `Org B ${runId}`, slug: `org-b-${runId}`, org_type: 'it_company' })
      .select('id')
      .single();

    orgAId = orgA!.id;
    orgBId = orgB!.id;
    createdOrgIds.push(orgAId, orgBId);

    await admin.from('organization_members').insert([
      { organization_id: orgAId, user_id: trainerAId, role_id: roleMap.get('trainer')! },
      { organization_id: orgAId, user_id: studentAId, role_id: roleMap.get('student')! },
      { organization_id: orgBId, user_id: studentB.userId, role_id: roleMap.get('student')! },
    ]);

    const { data: batchA } = await admin
      .from('batches')
      .insert({ organization_id: orgAId, name: 'Batch A', code: `BA-${runId}` })
      .select('id')
      .single();

    await admin.from('batch_members').insert({
      batch_id: batchA!.id,
      user_id: studentAId,
      member_role: 'student',
    });

    const { data: q } = await admin
      .from('questions')
      .insert({
        organization_id: orgAId,
        created_by: trainerAId,
        title: 'Sum Two Numbers',
        slug: `sum-two-${runId}`,
        difficulty: 'easy',
        default_marks: 20,
        is_published: true,
      })
      .select('id')
      .single();
    questionId = q!.id;

    await admin.from('test_cases').insert([
      { question_id: questionId, input_data: '2 3', expected_output: '5', is_hidden: false, order_index: 0 },
      { question_id: questionId, input_data: '10 25', expected_output: '35', is_hidden: true, order_index: 1 },
    ]);

    const now = new Date();
    const { data: exam } = await admin
      .from('exams')
      .insert({
        organization_id: orgAId,
        created_by: trainerAId,
        title: `Midterm ${runId}`,
        duration_minutes: 60,
        total_marks: 20,
        starts_at: new Date(now.getTime() - 60000).toISOString(),
        ends_at: new Date(now.getTime() + 3600000).toISOString(),
        status: 'active',
      })
      .select('id')
      .single();
    examId = exam!.id;

    await admin.from('exam_questions').insert({
      exam_id: examId,
      question_id: questionId,
      marks: 20,
      order_index: 0,
    });

    await admin.from('exam_assignments').insert({
      exam_id: examId,
      organization_id: orgAId,
      batch_id: batchA!.id,
    });
  }, 30000);

  it('3. Enforces hidden test case protection and cross-organization RLS isolation', async () => {
    const studentAClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${studentAToken}` } },
    });
    const trainerAClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${trainerAToken}` } },
    });
    const studentBClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${studentBToken}` } },
    });

    // Student A sees ONLY sample test case (is_hidden = false)
    const { data: studentACases } = await studentAClient
      .from('test_cases')
      .select('id, is_hidden')
      .eq('question_id', questionId);
    expect(studentACases?.length).toBe(1);
    expect(studentACases?.[0].is_hidden).toBe(false);

    // Trainer A sees both sample and hidden test cases
    const { data: trainerACases } = await trainerAClient
      .from('test_cases')
      .select('id, is_hidden')
      .eq('question_id', questionId);
    expect(trainerACases?.length).toBe(2);

    // Student B (Org B) cannot see Org A's exam or question
    const { data: orgBSeenExams } = await studentBClient.from('exams').select('id').eq('id', examId);
    expect(orgBSeenExams?.length ?? 0).toBe(0);
  });

  it('4. Executes full NestJS exam lifecycle: start, consent, proctoring event, autosave, submit, and RBAC-guarded result publication', async () => {
    // Start session
    const startRes = await fetch(`${baseUrl}/exams/${examId}/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({}),
    });
    expect(startRes.status).toBe(201);
    const session = (await startRes.json()) as { id: string; status: string };
    expect(session.status).toBe('in_progress');
    sessionId = session.id;

    // Consent
    const consentRes = await fetch(`${baseUrl}/proctoring/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        sessionId,
        policyVersion: '1.0',
        cameraConsented: true,
        microphoneConsented: true,
        screenConsented: true,
      }),
    });
    expect(consentRes.status).toBe(201);

    // Proctoring event
    const evRes = await fetch(`${baseUrl}/proctoring/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        sessionId,
        eventType: 'system_check_passed',
        severity: 'info',
      }),
    });
    expect(evRes.status).toBe(201);

    // Autosave
    const saveRes = await fetch(`${baseUrl}/exams/sessions/${sessionId}/autosave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        questionId,
        language: 'python',
        sourceCode: 'a, b = map(int, input().split())\nprint(a + b)',
        markedForReview: false,
      }),
    });
    expect(saveRes.status).toBe(201);

    // Submit session
    const subRes = await fetch(`${baseUrl}/exams/sessions/${sessionId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ autoSubmitted: false }),
    });
    expect(subRes.status).toBe(201);
    const submitted = (await subRes.json()) as { status: string };
    expect(submitted.status).toBe('submitted');

    // Student cannot publish results (RBAC 403)
    const studentPubRes = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    expect(studentPubRes.status).toBe(403);

    // Trainer publishes results
    const trainerPubRes = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerAToken}` },
    });
    expect(trainerPubRes.status).toBe(201);
    const pubJson = (await trainerPubRes.json()) as { publishedCount: number };
    expect(pubJson.publishedCount).toBe(1);
  }, 30000);
});
