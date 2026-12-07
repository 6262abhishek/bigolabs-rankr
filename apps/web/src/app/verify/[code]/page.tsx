import { Award, CheckCircle2, ShieldAlert } from 'lucide-react';

interface VerifyPayload {
  certificateCode: string;
  status: 'active' | 'revoked';
  issuedAt: string;
  revokedAt: string | null;
  recipientName: string;
  organizationName: string;
  examTitle: string;
  grade: string;
  percentage: number | null;
}

export default async function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const baseUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').trim().replace(/\/$/, '');

  let cert: VerifyPayload | null = null;
  try {
    const res = await fetch(`${baseUrl}/api/v1/certificates/verify/${encodeURIComponent(code)}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      cert = (await res.json()) as VerifyPayload;
    }
  } catch {
    cert = null;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <div className="flex items-center gap-3 text-blue-400">
          <Award className="h-6 w-6" />
          <span className="text-sm font-bold tracking-wider uppercase">BIG-O Labs Certificate Verification</span>
        </div>

        {!cert ? (
          <div className="mt-6 rounded-xl border border-red-900/60 bg-red-950/30 p-5 text-sm text-red-200">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-5 w-5 text-red-400" />
              Certificate Not Found
            </div>
            <p className="mt-1 text-xs text-red-300/80">
              No verified certificate matches ID <span className="font-mono">{code}</span>.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                cert.status === 'active'
                  ? 'bg-emerald-950 text-emerald-300'
                  : 'bg-red-950 text-red-300'
              }`}
            >
              {cert.status === 'active' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Verified &amp; Active
                </>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4" /> Revoked
                </>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-400">Recipient</div>
              <div className="text-xl font-bold">{cert.recipientName}</div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs">
              <div>
                <div className="text-slate-400">Certificate ID</div>
                <div className="mt-0.5 font-mono font-semibold">{cert.certificateCode}</div>
              </div>
              <div>
                <div className="text-slate-400">Issued Date</div>
                <div className="mt-0.5 font-semibold">{new Date(cert.issuedAt).toLocaleDateString()}</div>
              </div>
              <div>
                <div className="text-slate-400">Examination</div>
                <div className="mt-0.5 font-semibold">{cert.examTitle}</div>
              </div>
              <div>
                <div className="text-slate-400">Organization</div>
                <div className="mt-0.5 font-semibold">{cert.organizationName}</div>
              </div>
              <div>
                <div className="text-slate-400">Grade</div>
                <div className="mt-0.5 font-semibold">{cert.grade}</div>
              </div>
              <div>
                <div className="text-slate-400">Score</div>
                <div className="mt-0.5 font-semibold">
                  {cert.percentage !== null ? `${cert.percentage}%` : '—'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
