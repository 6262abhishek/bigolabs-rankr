import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import JSZip from 'jszip';
import type { Database } from '@bigolabs/shared';
import { AppModule } from '../src/app.module';
import { Judge0Service } from '../src/execution/judge0.service';
import { SupabaseService } from '../src/supabase/supabase.service';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('DSA Question Bank & Problem Authoring (e2e - TEST 1 to 8)', () => {
  let app: INestApplication;
  let admin: SupabaseClient<Database>;
  let baseUrl: string;
  const judge0Calls: Array<{ language: string; sourceCode: string; stdin: string }> = [];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';

  const runId = Date.now() + 9000;
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  let superAdminToken = '';
  let orgAdminToken = '';
  let otherTrainerToken = '';
  let trainerToken = '';
  let studentToken = '';
  let orgId = '';
  let batchId = '';
  let reverseListId = '';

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
          return {
            statusId: 3,
            statusDescription: 'Accepted',
            stdout: params.stdin.includes('[1,2]') ? '[2,1]' : '[5,4,3,2,1]',
            stderr: null,
            compileOutput: null,
            timeMs: 9,
            memoryKb: 3072,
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
    baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
    admin = app.get(SupabaseService).getAdminClient();

    const saEmail = `sa.dsa.${runId}@rankr-test.local`;
    const saPass = `RankrSA!${runId}`;
    const { data: saData } = await admin.auth.admin.createUser({
      email: saEmail,
      password: saPass,
      email_confirm: true,
      user_metadata: { full_name: 'DSA Super Admin' },
    });
    createdUserIds.push(saData.user!.id);
    await admin.from('profiles').update({ is_super_admin: true }).eq('id', saData.user!.id);
    superAdminToken = (await loginAs(saEmail, saPass)).token;

    // Org 1
    const oaEmail = `oa.dsa.${runId}@rankr-test.local`;
    const orgRes = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `DSA Academy ${runId}`,
        orgType: 'university',
        contactEmail: `dsa.${runId}@academy.edu`,
        contactPerson: 'Prof. DSA',
        status: 'active',
        adminEmail: oaEmail,
        adminName: 'DSA Org Admin',
      }),
    });
    orgId = ((await orgRes.json()) as { id: string }).id;
    createdOrgIds.push(orgId);
    const { data: oaProf } = await admin.from('profiles').select('id').eq('email', oaEmail).single();
    createdUserIds.push(oaProf!.id);
    const pass = `Pass!${runId}`;
    await admin.auth.admin.updateUserById(oaProf!.id, { password: pass });
    orgAdminToken = (await loginAs(oaEmail, pass)).token;

    // Org 2 for cross-org isolation
    const oa2Email = `oa2.dsa.${runId}@rankr-test.local`;
    const org2Res = await fetch(`${baseUrl}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: `Other DSA Org ${runId}`,
        orgType: 'college',
        contactEmail: `other.${runId}@academy.edu`,
        contactPerson: 'Other Prof',
        status: 'active',
        adminEmail: oa2Email,
        adminName: 'Other Org Admin',
      }),
    });
    const otherOrgId = ((await org2Res.json()) as { id: string }).id;
    createdOrgIds.push(otherOrgId);
    const { data: oa2Prof } = await admin.from('profiles').select('id').eq('email', oa2Email).single();
    createdUserIds.push(oa2Prof!.id);
    await admin.auth.admin.updateUserById(oa2Prof!.id, { password: pass });
    otherTrainerToken = (await loginAs(oa2Email, pass)).token;

    const batchRes = await fetch(`${baseUrl}/org-admin/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ name: 'DSA Batch A', code: `DSA-${runId}` }),
    });
    batchId = ((await batchRes.json()) as { id: string }).id;

    const stuEmail = `stu.dsa.${runId}@rankr-test.local`;
    const stuRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ email: stuEmail, fullName: 'DSA Student', roleCode: 'student', batchId }),
    });
    const stuUid = ((await stuRes.json()) as { user_id: string }).user_id;
    createdUserIds.push(stuUid);
    await admin.auth.admin.updateUserById(stuUid, { password: pass });
    studentToken = (await loginAs(stuEmail, pass)).token;

    const trEmail = `tr.dsa.${runId}@rankr-test.local`;
    const trRes = await fetch(`${baseUrl}/org-admin/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgAdminToken}` },
      body: JSON.stringify({ email: trEmail, fullName: 'DSA Trainer', roleCode: 'trainer', batchIds: [batchId] }),
    });
    const trUid = ((await trRes.json()) as { user_id: string }).user_id;
    createdUserIds.push(trUid);
    await admin.auth.admin.updateUserById(trUid, { password: pass });
    trainerToken = (await loginAs(trEmail, pass)).token;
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

  it('TEST 1 & 2. Linked List Reverse question + Media + Examples + Hints + Student-safe Preview & RLS', async () => {
    const topicsRes = await fetch(`${baseUrl}/questions/topics`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(topicsRes.status).toBe(200);
    const topicsBody = (await topicsRes.json()) as { flat: Array<{ id: string; slug: string }> };
    const llTopic = topicsBody.flat.find((t) => t.slug === 'reverse-linked-list');
    expect(llTopic).toBeDefined();

    const createRes = await fetch(`${baseUrl}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({
        title: `Reverse Linked List ${runId}`,
        problemStatement: 'Given the `head` of a singly linked list, reverse the list in $O(n)$ time.\n```mermaid\ngraph LR\n1 --> 2 --> 3 --> NULL\n```',
        difficulty: 'easy',
        executionMode: 'FUNCTION_BASED',
        functionSignature: {
          functionName: 'reverseList',
          returnType: 'ListNode',
          parameters: [{ name: 'head', type: 'ListNode' }],
        },
        companyTags: ['Google', 'Amazon'],
        verificationStatus: 'verified_company',
        tags: ['Linked Lists', 'Reverse Linked List'],
        topicIds: [llTopic!.id],
        primaryTopicId: llTopic!.id,
        allowedLanguages: ['cpp', 'java', 'python', 'javascript'],
        visualizerConfig: { type: 'linked_list', data: '1,2,3,4,5' },
        examples: [{ inputText: 'head = [1,2,3,4,5]', outputText: '[5,4,3,2,1]', explanation: 'Pointers reversed.' }],
        hints: [{ contentMarkdown: 'Use three pointers: prev, curr, next.', isEnabled: true }],
        editorial: { approachMarkdown: 'Iterative pointer reversal.', timeComplexity: 'O(n)', spaceComplexity: 'O(1)', isVisibleToStudents: false },
        visibleTestCases: [{ inputData: '[1,2,3,4,5]', expectedOutput: '[5,4,3,2,1]' }],
        hiddenTestCases: [{ inputData: '[1,2]', expectedOutput: '[2,1]' }],
      }),
    });
    expect(createRes.status).toBe(201);
    reverseListId = ((await createRes.json()) as { id: string }).id;

    // Upload diagram PNG to private question-media bucket
    const fd = new FormData();
    fd.append('file', new Blob([TINY_PNG], { type: 'image/png' }), 'll-diagram.png');
    const mediaRes = await fetch(`${baseUrl}/questions/${reverseListId}/media?caption=Linked+List+Pointers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
      body: fd,
    });
    expect(mediaRes.status).toBe(201);
    const mediaBody = (await mediaRes.json()) as { signedUrl: string };
    expect(mediaBody.signedUrl).toContain('question-media');

    // Student-safe preview must return examples, hints, media signed URL, starter_code, and ZERO hidden test cases or non-visible editorial
    const previewRes = await fetch(`${baseUrl}/questions/${reverseListId}/preview`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    expect(previewRes.status).toBe(200);
    const prev = (await previewRes.json()) as {
      question_examples: unknown[];
      question_hints: unknown[];
      question_media: Array<{ signedUrl: string }>;
      test_cases: Array<{ input_data: string }>;
      editorial: unknown;
      question_versions: Array<{ starter_code: Record<string, string> }>;
    };
    expect(prev.question_examples.length).toBe(1);
    expect(prev.question_hints.length).toBe(1);
    expect(prev.question_media[0].signedUrl).toBeTruthy();
    expect(prev.test_cases.length).toBe(1); // Only visible sample case!
    expect(prev.test_cases[0].input_data).toBe('[1,2,3,4,5]');
    expect(prev.editorial).toBeNull();
    expect(prev.question_versions[0].starter_code.cpp).toContain('ListNode* reverseList');
    expect(prev.question_versions[0].starter_code.java).toContain('ListNode reverseList');
    expect(prev.question_versions[0].starter_code.python).toContain('def reverseList');
  });

  it('TEST 3-8. Multi-topic DSA Bank, Filters, Draft/Publish/Duplicate/Archive, ZIP+Image Import, Exam Execution & Isolation', async () => {
    // TEST 3: Create Arrays, Trees, Graphs, DP questions
    for (const item of [
      { title: `Max Subarray ${runId}`, diff: 'easy', tag: 'Arrays', co: 'Amazon' },
      { title: `LCA Binary Tree ${runId}`, diff: 'medium', tag: 'Trees', co: 'Meta' },
      { title: `Shortest Path DAG ${runId}`, diff: 'hard', tag: 'Graphs', co: 'Google' },
      { title: `Edit Distance DP ${runId}`, diff: 'hard', tag: 'Dynamic Programming', co: 'Microsoft' },
    ]) {
      const r = await fetch(`${baseUrl}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
        body: JSON.stringify({
          title: item.title,
          problemStatement: `Solve ${item.title} in optimal complexity.`,
          difficulty: item.diff,
          tags: [item.tag],
          companyName: item.co,
          status: 'draft',
          visibleTestCases: [{ inputData: '1', expectedOutput: '1' }],
        }),
      });
      expect(r.status).toBe(201);
    }

    // TEST 4: Search & filter
    const fRes = await fetch(`${baseUrl}/questions?difficulty=hard&company=Microsoft&topic=Dynamic`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(fRes.status).toBe(200);
    const fRows = (await fRes.json()) as Array<{ title: string }>;
    expect(fRows.some((q) => q.title.includes('Edit Distance DP'))).toBe(true);

    // TEST 5: Publish, Duplicate, Archive
    const pubRes = await fetch(`${baseUrl}/questions/${reverseListId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(pubRes.status).toBe(201);

    const dupRes = await fetch(`${baseUrl}/questions/${reverseListId}/duplicate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(dupRes.status).toBe(201);
    const dupId = ((await dupRes.json()) as { id: string }).id;

    const archRes = await fetch(`${baseUrl}/questions/${dupId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({ isArchived: true }),
    });
    expect(archRes.status).toBe(200);

    // TEST 6: ZIP import with image, hints, examples, test cases
    const zip = new JSZip();
    zip.file(
      'q1/question.json',
      JSON.stringify({
        title: `ZIP Tree Question ${runId}`,
        problemStatement: 'Traverse binary tree.',
        difficulty: 'medium',
        examples: [{ inputText: '[1,2,3]', outputText: '[1,2,3]' }],
        hints: [{ contentMarkdown: 'Use recursion.' }],
        visibleTestCases: [{ inputData: '[1,2,3]', expectedOutput: '[1,2,3]' }],
      }),
    );
    zip.file('q1/images/tree.png', TINY_PNG);
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const zFd = new FormData();
    zFd.append('file', new Blob([new Uint8Array(zipBuf)]), 'dsa-pack.zip');
    const upRes = await fetch(`${baseUrl}/questions/import/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${trainerToken}` },
      body: zFd,
    });
    expect(upRes.status).toBe(201);
    expect(((await upRes.json()) as { successCount: number }).successCount).toBe(1);

    // TEST 7: Exam creation + C++ ListNode execution
    const exRes = await fetch(`${baseUrl}/exams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${trainerToken}` },
      body: JSON.stringify({
        title: `Linked List Exam ${runId}`,
        durationMinutes: 60,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'active',
        questions: [{ questionId: reverseListId, marks: 100, orderIndex: 0 }],
        batchIds: [batchId],
      }),
    });
    expect(exRes.status).toBe(201);
    const exId = ((await exRes.json()) as { id: string }).id;

    const sessRes = await fetch(`${baseUrl}/exams/${exId}/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({}),
    });
    const sessId = ((await sessRes.json()) as { id: string }).id;

    const subRes = await fetch(`${baseUrl}/execution/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId: sessId,
        questionId: reverseListId,
        language: 'cpp',
        sourceCode: 'class Solution { public: ListNode* reverseList(ListNode* head) { return head; } };',
        submissionType: 'submit',
      }),
    });
    expect(subRes.status).toBe(201);
    const subBody = (await subRes.json()) as { result: { verdict: string; passed_test_cases: number; total_test_cases: number } };
    expect(subBody.result.verdict).toBe('accepted');
    expect(subBody.result.passed_test_cases).toBe(2);
    expect(judge0Calls.some((c) => c.language === 'cpp' && c.sourceCode.includes('struct ListNode'))).toBe(true);

    // TEST 8: Cross-organization isolation
    const crossUpdate = await fetch(`${baseUrl}/questions/${reverseListId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherTrainerToken}` },
      body: JSON.stringify({ title: 'Hacked Title' }),
    });
    expect(crossUpdate.status).toBe(403);
  }, 60000);
});
