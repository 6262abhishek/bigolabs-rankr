import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { Database } from '@bigolabs/shared';
import { AppModule } from '../src/app.module';
import { Judge0Service } from '../src/execution/judge0.service';
import { SupabaseService } from '../src/supabase/supabase.service';

describe('Advanced Coding Platform Features (e2e - 16 Acceptance Criteria)', () => {
  let app: INestApplication;
  let admin: SupabaseClient<Database>;
  let baseUrl: string;
  const judge0Calls: Array<{ language: string; sourceCode: string; stdin: string }> = [];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';

  const runId = Date.now() + 5000;
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  let superAdminToken = '';
  let orgAdminToken = '';
  let otherOrgAdminToken = '';
  let trainerToken = '';
  let studentToken = '';
  let orgId = '';
  let otherOrgId = '';
  let batchId = '';
  let studentUserId = '';
  let trainerUserId = '';
  let cppFuncQuestionId = '';
  let examId = '';
  let certId = '';
  let certCode = '';

  const loginAs = async (email: string, password: string) => {
    const client = createClient<Database>(supabaseUrl, publishableKey);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    return { userId: data.user!.id, token: data.session!.access_token };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Judge0Service)
      .useValue({
        executeInSandbox: async (params: { language: string; sourceCode: string; stdin: string }) => {
          judge0Calls.push(params);
          const expected = params.stdin.includes('3,2,4') ? '[1,2]' : '[0,1]';
          return {
            statusId: 3,
            statusDescription: 'Accepted',
            stdout: expected,
            stderr: null,
            compileOutput: null,
            timeMs: 12,
            memoryKb: 4096,
          };
        },
      })
      .compile();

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

    const saEmail = `sa.adv.${runId}@rankr-test.local`;
    const saPass = `RankrSA!${runId}`;
    const { data: saData } = await admin.auth.admin.createUser({
      email: saEmail,
      password: saPass,
      email_confirm: true,
      user_metadata: { full_name: 'Adv Super Admin' },
    });
    createdUserIds.push(saData.user!.id);
    await admin.from('profiles').update({ is_super_admin: true }).eq('id', saData.user!.id);
    superAdminToken = (await loginAs(saEmail, saPass)).token;

    // Create Org 1 + Org Admin + Batch + Trainer + Student
    const oaEmail = `oa.adv.${runId}@rankr-test.local`;
    const orgRes = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `Adv Tech University ${runId}`,
        orgType: 'university',
        contactEmail: `contact.${runId}@adv.edu`,
        contactPerson: 'Dean Adv',
        status: 'active',
        adminEmail: oaEmail,
        adminName: 'Adv Org Admin',
      }),
    });
    expect(orgRes.status).toBe(201);
    orgId = ((await orgRes.json()) as { id: string }).id;
    createdOrgIds.push(orgId);

    const { data: oaProf } = await admin.from('profiles').select('id').eq('email', oaEmail).single();
    createdUserIds.push(oaProf!.id);
    const oaPass = `OrgAdmin!${runId}`;
    await admin.auth.admin.updateUserById(oaProf!.id, { password: oaPass });
    orgAdminToken = (await loginAs(oaEmail, oaPass)).token;

    // Create Org 2 for cross-tenant isolation test
    const oa2Email = `oa2.adv.${runId}@rankr-test.local`;
    const org2Res = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `Other University ${runId}`,
        orgType: 'university',
        contactEmail: `other.${runId}@adv.edu`,
        contactPerson: 'Other Dean',
        status: 'active',
        adminEmail: oa2Email,
        adminName: 'Other Org Admin',
      }),
    });
    expect(org2Res.status).toBe(201);
    otherOrgId = ((await org2Res.json()) as { id: string }).id;
    createdOrgIds.push(otherOrgId);
    const { data: oa2Prof } = await admin.from('profiles').select('id').eq('email', oa2Email).single();
    createdUserIds.push(oa2Prof!.id);
    await admin.auth.admin.updateUserById(oa2Prof!.id, { password: oaPass });
    otherOrgAdminToken = (await loginAs(oa2Email, oaPass)).token;

    const batchRes = await fetch(`${baseUrl}/org-admin/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        name: 'B.Tech CSE 2026',
        code: `ADV26-${runId}`,
        courseDegree: 'B.Tech',
        semesterYear: '5th Semester',
      }),
    });
    expect(batchRes.status).toBe(201);
    batchId = ((await batchRes.json()) as { id: string }).id;

    const stuEmail = `stu.adv.${runId}@rankr-test.local`;
    const stuRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        email: stuEmail,
        fullName: 'Adv Student',
        roleCode: 'student',
        batchId,
        studentProfile: {
          rollNumber: `ROLL-${runId}`,
          courseDegree: 'B.Tech',
          semesterYear: '5th Semester',
        },
      }),
    });
    expect(stuRes.status).toBe(201);
    studentUserId = ((await stuRes.json()) as { user_id: string }).user_id;
    createdUserIds.push(studentUserId);
    const stuPass = `StuPass!${runId}`;
    await admin.auth.admin.updateUserById(studentUserId, { password: stuPass });
    studentToken = (await loginAs(stuEmail, stuPass)).token;

    const trEmail = `tr.adv.${runId}@rankr-test.local`;
    const trRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({
        email: trEmail,
        fullName: 'Adv Trainer',
        roleCode: 'trainer',
        batchIds: [batchId],
      }),
    });
    expect(trRes.status).toBe(201);
    trainerUserId = ((await trRes.json()) as { user_id: string }).user_id;
    createdUserIds.push(trainerUserId);
    const trPass = `TrPass!${runId}`;
    await admin.auth.admin.updateUserById(trainerUserId, { password: trPass });
    trainerToken = (await loginAs(trEmail, trPass)).token;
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

  it('1-4. C++ Function-Based question -> Student starter code -> Hidden driver wrap -> Judge0 execution', async () => {
    const qRes = await fetch(`${baseUrl}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({
        title: `Two Sum C++ ${runId}`,
        problemStatement: 'Return indices of two numbers adding up to target.',
        difficulty: 'easy',
        executionMode: 'FUNCTION_BASED',
        functionSignature: {
          functionName: 'twoSum',
          returnType: 'int[]',
          parameters: [
            { name: 'nums', type: 'int[]' },
            { name: 'target', type: 'int' },
          ],
        },
        companyName: 'Google',
        tags: ['arrays', 'hashmap'],
        allowedLanguages: ['cpp', 'python'],
        visibleTestCases: [{ inputData: '[2,7,11,15]\n9', expectedOutput: '[0,1]' }],
        hiddenTestCases: [{ inputData: '[3,2,4]\n6', expectedOutput: '[1,2]' }],
      }),
    });
    expect(qRes.status).toBe(201);
    cppFuncQuestionId = ((await qRes.json()) as { id: string }).id;

    // Build exam & assign to batch
    const examRes = await fetch(`${baseUrl}/exams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({
        title: `C++ Function Exam ${runId}`,
        durationMinutes: 60,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'active',
        questions: [{ questionId: cppFuncQuestionId, marks: 100, orderIndex: 0 }],
        batchIds: [batchId],
      }),
    });
    expect(examRes.status).toBe(201);
    examId = ((await examRes.json()) as { id: string }).id;

    // Student reads starter_code via RLS and cannot read question_execution_configs or hidden test cases
    const studentClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${studentToken}` } },
    });
    const { data: qv } = await studentClient
      .from('question_versions')
      .select('starter_code')
      .eq('question_id', cppFuncQuestionId)
      .single();
    const starterMap = qv!.starter_code as Record<string, string>;
    expect(starterMap.cpp).toContain('class Solution');
    expect(starterMap.cpp).toContain('twoSum');

    const { data: execCfgLeak } = await studentClient
      .from('question_execution_configs')
      .select('driver_code')
      .eq('question_id', cppFuncQuestionId);
    expect((execCfgLeak ?? []).length).toBe(0);

    // Student starts session & submits C++ Solution
    const sessRes = await fetch(`${baseUrl}/exams/${examId}/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    expect(sessRes.status).toBe(201);
    const sessionId = ((await sessRes.json()) as { id: string }).id;

    const subRes = await fetch(`${baseUrl}/execution/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId,
        questionId: cppFuncQuestionId,
        language: 'cpp',
        sourceCode: 'class Solution { public: vector<int> twoSum(vector<int>& nums, int target) { return {0, 1}; } };',
        submissionType: 'submit',
      }),
    });
    expect(subRes.status).toBe(201);
    const subBody = (await subRes.json()) as { result: { verdict: string; passed_test_cases: number; total_test_cases: number } };
    expect(subBody.result.verdict).toBe('accepted');
    expect(subBody.result.passed_test_cases).toBe(2);
    expect(subBody.result.total_test_cases).toBe(2);
    // Verify Judge0 received wrapped C++ driver code (contains int main())
    expect(judge0Calls.some((c) => c.language === 'cpp' && c.sourceCode.includes('int main()'))).toBe(true);

    const finalRes = await fetch(`${baseUrl}/exams/sessions/${sessionId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    expect(finalRes.status).toBe(201);
  });

  it('5-7. Bulk Excel import of 100 questions (98 valid + 2 invalid) + ZIP traversal protection + search filter', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Questions');
    ws.addRow([
      'title',
      'problemStatement',
      'difficulty',
      'companyName',
      'tags',
      'sampleInput',
      'sampleOutput',
    ]);
    for (let i = 1; i <= 98; i++) {
      ws.addRow([
        `Bulk Q ${i} ${runId}`,
        `Solve algorithmic challenge number ${i} cleanly.`,
        i % 3 === 0 ? 'hard' : i % 2 === 0 ? 'medium' : 'easy',
        i % 2 === 0 ? 'Amazon' : 'Google',
        'arrays',
        '1 2',
        '3',
      ]);
    }
    // 2 invalid rows (missing test cases / short title)
    ws.addRow(['X', 'Too short title', 'easy', 'Google', 'arrays', '1', '1']);
    ws.addRow([`No Tests ${runId}`, 'Valid statement without any test cases', 'medium', 'Google', 'dp', '', '']);

    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());
    const fd = new FormData();
    fd.append('file', new Blob([xlsxBuffer]), 'bulk-100.xlsx');

    const prevRes = await fetch(`${baseUrl}/questions/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
      body: fd,
    });
    expect(prevRes.status).toBe(201);
    const preview = (await prevRes.json()) as {
      totalCount: number;
      validCount: number;
      invalidCount: number;
    };
    expect(preview.totalCount).toBe(100);
    expect(preview.validCount).toBe(98);
    expect(preview.invalidCount).toBe(2);

    const commitRes = await fetch(`${baseUrl}/questions/import/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify(preview),
    });
    expect(commitRes.status).toBe(201);
    const commitBody = (await commitRes.json()) as { status: string; successCount: number; failedCount: number };
    expect(commitBody.status).toBe('partial');
    expect(commitBody.successCount).toBe(98);
    expect(commitBody.failedCount).toBe(2);

    // ZIP path traversal protection
    const badZip = new JSZip();
    badZip.file('../../evil.txt', 'pwned');
    const badZipBuf = await badZip.generateAsync({ type: 'nodebuffer' });
    const badFd = new FormData();
    badFd.append('file', new Blob([new Uint8Array(badZipBuf)]), 'evil.zip');
    const badZipRes = await fetch(`${baseUrl}/questions/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
      body: badFd,
    });
    expect(badZipRes.status).toBe(400);

    // Search & filter by executionMode=FUNCTION_BASED & company=Google
    const filterRes = await fetch(
      `${baseUrl}/questions?executionMode=FUNCTION_BASED&company=Google&difficulty=easy`,
      { headers: { Authorization: `Bearer ${trainerToken}` } },
    );
    expect(filterRes.status).toBe(200);
    const filtered = (await filterRes.json()) as Array<{ id: string }>;
    expect(filtered.some((q) => q.id === cppFuncQuestionId)).toBe(true);
  }, 60000);

  it('10-16. XLSX & PDF Exports, Result Publish, Certificate PDF & QR Verification, Revocation & Multi-Tenant Isolation', async () => {
    // 10. Student XLSX & PDF exports
    const stuXlsx = await fetch(`${baseUrl}/reports/students/export?format=xlsx&batchId=${batchId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` },
    });
    expect(stuXlsx.status).toBe(200);
    expect(stuXlsx.headers.get('content-type')).toContain('spreadsheetml');

    const stuPdf = await fetch(`${baseUrl}/reports/students/export?format=pdf&batchId=${batchId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` },
    });
    expect(stuPdf.status).toBe(200);
    expect(stuPdf.headers.get('content-type')).toContain('application/pdf');

    // 12. Trainer publishes results -> certificate generated
    const pubRes = await fetch(`${baseUrl}/results/exams/${examId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({ batchId }),
    });
    expect(pubRes.status).toBe(201);

    // 11. Exam XLSX & PDF exports
    const examXlsx = await fetch(`${baseUrl}/reports/exams/${examId}/export?format=xlsx`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` },
    });
    expect(examXlsx.status).toBe(200);

    const examPdf = await fetch(`${baseUrl}/reports/exams/${examId}/export?format=pdf`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` },
    });
    expect(examPdf.status).toBe(200);

    // 13-14. Student fetches & downloads certificate PDF
    const { data: certs } = await admin
      .from('certificates')
      .select('id, certificate_code')
      .eq('exam_id', examId)
      .eq('user_id', studentUserId);
    expect((certs ?? []).length).toBe(1);
    certId = certs![0].id;
    certCode = certs![0].certificate_code;

    const certPdf = await fetch(`${baseUrl}/certificates/${certId}/pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    expect(certPdf.status).toBe(200);
    expect(certPdf.headers.get('content-type')).toContain('application/pdf');

    // 15. Public verification by certificateCode (no private email exposed)
    const verifyRes = await fetch(`${baseUrl}/certificates/verify/${certCode}`);
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as Record<string, unknown>;
    expect(verifyBody.certificateCode).toBe(certCode);
    expect(verifyBody.status).toBe('active');
    expect(verifyBody.email).toBeUndefined();

    // 16. Cross-organization access restriction
    const crossExport = await fetch(`${baseUrl}/reports/exams/${examId}/export?format=pdf`, {
      headers: { Authorization: `Bearer ${otherOrgAdminToken}` },
    });
    expect(crossExport.status).toBe(403);

    const crossRevoke = await fetch(`${baseUrl}/certificates/${certId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherOrgAdminToken}` },
      body: JSON.stringify({ reason: 'Unauthorized' }),
    });
    expect(crossRevoke.status).toBe(403);

    // Authorized Org Admin revokes certificate
    const revokeRes = await fetch(`${baseUrl}/certificates/${certId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ reason: 'Test revocation' }),
    });
    expect(revokeRes.status).toBe(201);

    const verifyRevoked = await fetch(`${baseUrl}/certificates/verify/${certCode}`);
    expect(((await verifyRevoked.json()) as { status: string }).status).toBe('revoked');
  });
});

