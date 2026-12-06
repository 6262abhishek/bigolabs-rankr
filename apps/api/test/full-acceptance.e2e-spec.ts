import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@bigolabs/shared';
import { AppModule } from '../src/app.module';
import { SupabaseService } from '../src/supabase/supabase.service';

describe('Full Academic, Question Bank & Exam Builder Acceptance Flow (e2e)', () => {
  let app: INestApplication;
  let admin: SupabaseClient<Database>;
  let baseUrl: string;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';

  const runId = Date.now() + 1000;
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
  let easyQId = '';
  let mediumQId = '';
  let hardQId = '';
  let examId = '';
  let sessionId = '';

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

    const saEmail = `sa.full.${runId}@rankr-test.local`;
    const saPass = `RankrSA!${runId}`;
    const { data: saData, error: saErr } = await admin.auth.admin.createUser({
      email: saEmail,
      password: saPass,
      email_confirm: true,
      user_metadata: { full_name: 'Acceptance Super Admin' },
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

  it('1. Super Admin creates organization & Org Admin creates Academic Batch, Student & Trainer', async () => {
    const orgAdminEmail = `oa.full.${runId}@rankr-test.local`;
    const orgRes = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `Acceptance University ${runId}`,
        orgType: 'university',
        contactEmail: `contact.${runId}@acceptance.edu`,
        contactPerson: 'Dr. Dean',
        contactPhone: '+91-9876543210',
        address: 'Bengaluru, India',
        status: 'active',
        adminEmail: orgAdminEmail,
        adminName: 'Acceptance Org Admin',
      }),
    });
    expect(orgRes.status).toBe(201);
    const orgBody = (await orgRes.json()) as { id: string };
    orgId = orgBody.id;
    createdOrgIds.push(orgId);

    const { data: oaProfile } = await admin.from('profiles').select('id').eq('email', orgAdminEmail).single();
    createdUserIds.push(oaProfile!.id);
    const oaPass = `OrgAdmin!${runId}`;
    await admin.auth.admin.updateUserById(oaProfile!.id, { password: oaPass });
    orgAdminToken = (await loginAs(orgAdminEmail, oaPass)).token;

    const batchRes = await fetch(`${baseUrl}/org-admin/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        name: 'B.Tech CSE 2026 - Batch A',
        code: `CSE26A-${runId}`,
        institutionName: 'ABC Institute of Technology',
        courseDegree: 'B.Tech',
        department: 'Computer Science',
        branch: 'CSE',
        semesterYear: '5th Semester',
        academicSession: '2025-2026',
        startsOn: '2026-01-10',
        endsOn: '2026-06-30',
      }),
    });
    expect(batchRes.status).toBe(201);
    const batchBody = await batchRes.json();
    batchId = batchBody.id;
    expect(batchBody.course_degree).toBe('B.Tech');

    const studentEmail = `student.full.${runId}@rankr-test.local`;
    const stuRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        email: studentEmail,
        fullName: 'Aarav Sharma',
        phone: '+91-9000000001',
        roleCode: 'student',
        batchId,
        studentProfile: {
          rollNumber: `CSE-${runId}`,
          registrationNumber: `REG-${runId}`,
          institutionName: 'ABC Institute of Technology',
          universityName: 'ABC University',
          courseDegree: 'B.Tech',
          department: 'Computer Science',
          branch: 'CSE',
          semesterYear: '5th Semester',
        },
      }),
    });
    expect(stuRes.status).toBe(201);
    const stuBody = (await stuRes.json()) as { user_id: string };
    studentUserId = stuBody.user_id;
    createdUserIds.push(studentUserId);

    const stuPass = `Student!${runId}`;
    await admin.auth.admin.updateUserById(studentUserId, { password: stuPass });
    studentToken = (await loginAs(studentEmail, stuPass)).token;

    const trainerEmail = `trainer.full.${runId}@rankr-test.local`;
    const trRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        email: trainerEmail,
        fullName: 'Prof. Vikram Rao',
        phone: '+91-9000000002',
        roleCode: 'trainer',
        batchIds: [batchId],
        trainerProfile: {
          trainerCode: `TR-${runId}`,
          expertiseDomains: ['Data Structures & Algorithms', 'Java Development', 'Full Stack Development'],
          programmingLanguages: ['java', 'python', 'cpp'],
          skills: ['Graphs', 'Dynamic Programming'],
          experienceYears: 8,
          qualification: 'M.Tech CSE',
        },
      }),
    });
    expect(trRes.status).toBe(201);
    const trBody = (await trRes.json()) as { user_id: string };
    trainerUserId = trBody.user_id;
    createdUserIds.push(trainerUserId);

    const trPass = `Trainer!${runId}`;
    await admin.auth.admin.updateUserById(trainerUserId, { password: trPass });
    trainerToken = (await loginAs(trainerEmail, trPass)).token;
  });

  it('2. Trainer creates Easy/Medium/Hard questions and searches Question Bank', async () => {
    const createQuestion = async (payload: Record<string, unknown>) => {
      const res = await fetch(`${baseUrl}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
        body: JSON.stringify(payload),
      });
      expect(res.status).toBe(201);
      return res.json();
    };

    const q1 = await createQuestion({
      title: `Two Sum ${runId}`,
      problemStatement: 'Find two numbers adding up to target.',
      difficulty: 'easy',
      defaultMarks: 20,
      companyName: 'Amazon',
      isSourceVerified: true,
      tags: ['arrays', 'hashmap'],
      allowedLanguages: ['python', 'cpp', 'java'],
      visibleTestCases: [{ inputData: '2 7 11 15\n9', expectedOutput: '0 1' }],
      hiddenTestCases: [{ inputData: '3 2 4\n6', expectedOutput: '1 2' }],
    });
    easyQId = q1.id;

    const q2 = await createQuestion({
      title: `Longest Subsequence ${runId}`,
      problemStatement: 'Compute LIS length.',
      difficulty: 'medium',
      defaultMarks: 30,
      companyName: 'Google',
      isSourceVerified: false,
      tags: ['dp', 'binary-search'],
      allowedLanguages: ['python', 'cpp'],
      visibleTestCases: [{ inputData: '10 9 2 5 3 7 101 18', expectedOutput: '4' }],
    });
    mediumQId = q2.id;

    const q3 = await createQuestion({
      title: `Shortest Path Grid ${runId}`,
      problemStatement: 'Find shortest path with obstacles.',
      difficulty: 'hard',
      defaultMarks: 50,
      companyName: 'Microsoft',
      isSourceVerified: true,
      tags: ['graphs', 'bfs'],
      allowedLanguages: ['cpp', 'java'],
      visibleTestCases: [{ inputData: '3 3', expectedOutput: '4' }],
    });
    hardQId = q3.id;

    const searchRes = await fetch(
      `${baseUrl}/questions?difficulty=medium&company=Google&topic=dp`,
      { headers: { Authorization: `Bearer ${trainerToken}` } },
    );
    expect(searchRes.status).toBe(200);
    const searchRows = await searchRes.json();
    expect(searchRows.some((r: { id: string }) => r.id === mediumQId)).toBe(true);
    expect(searchRows.some((r: { id: string }) => r.id === easyQId)).toBe(false);
  });

  it('3. Trainer builds Exam, assigns to Batch, Student attends, Trainer publishes Results', async () => {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 3600_000).toISOString();

    const examRes = await fetch(`${baseUrl}/exams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({
        title: `Midterm Coding Exam ${runId}`,
        description: 'Acceptance test midterm',
        institutionName: 'ABC Institute of Technology',
        courseDegree: 'B.Tech',
        semesterYear: '5th Semester',
        durationMinutes: 90,
        startsAt,
        endsAt,
        maxAttempts: 1,
        allowedLanguages: ['python', 'cpp', 'java'],
        negativeMarkingPercent: 0,
        randomizeQuestions: false,
        autoSubmitOnTimeout: true,
        requireDesktopApp: false,
        status: 'active',
        questions: [
          { questionId: easyQId, marks: 20, orderIndex: 0 },
          { questionId: mediumQId, marks: 30, orderIndex: 1 },
          { questionId: hardQId, marks: 50, orderIndex: 2 },
        ],
      }),
    });
    expect(examRes.status).toBe(201);
    const examBody = await examRes.json();
    examId = examBody.id;
    expect(examBody.total_marks).toBe(100);

    const assignRes = await fetch(`${baseUrl}/exams/${examId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({ batchIds: [batchId] }),
    });
    expect(assignRes.status).toBe(201);
    const assignBody = await assignRes.json();
    expect(assignBody.assignedBatchCount).toBe(1);
    expect(assignBody.assignedStudentsCount).toBe(1);

    const startRes = await fetch(`${baseUrl}/exams/${examId}/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    expect(startRes.status).toBe(201);
    const startBody = (await startRes.json()) as { id?: string; session?: { id: string } };
    sessionId = startBody.id ?? startBody.session!.id;

    const submitRes = await fetch(`${baseUrl}/exams/sessions/${sessionId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    expect(submitRes.status).toBe(201);

    const previewRes = await fetch(`${baseUrl}/results/exams/${examId}/preview`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.candidates.length).toBe(1);

    const publishRes = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({ batchId }),
    });
    expect(publishRes.status).toBe(201);

    const studentClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${studentToken}` } },
    });
    const { data: myRows, error: myErr } = await studentClient
      .from('results')
      .select('exam_id, status')
      .eq('user_id', studentUserId);
    expect(myErr).toBeNull();
    expect((myRows ?? []).some((r) => r.exam_id === examId && r.status === 'published')).toBe(true);
  });
});
