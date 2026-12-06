import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@bigolabs/shared';

declare global {
  interface Window {
    rankrDesktop?: {
      getDeviceInfo: () => Promise<{
        platform: string;
        osVersion: string;
        arch: string;
        cpus: number;
        totalMemGb: number;
        appVersion: string;
      }>;
      setFullscreen: (enable: boolean) => Promise<boolean>;
      onWindowBlur: (cb: () => void) => () => void;
      onFullscreenExit: (cb: () => void) => () => void;
    };
  }
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? 'https://kdfikvjrfqmrsaieqmtv.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_QIrL4a7M_n7Ux6Rf-ANwcg_sNv3x2Jq';
const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

const supabase = createClient<Database>(supabaseUrl, supabaseKey);

type Step = 'login' | 'exams' | 'checks' | 'consent' | 'active';

export function App() {
  const [step, setStep] = useState<Step>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [exams, setExams] = useState<Database['public']['Tables']['exams']['Row'][]>([]);
  const [selectedExam, setSelectedExam] = useState<Database['public']['Tables']['exams']['Row'] | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Device check states
  const [cameraOk, setCameraOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [networkOk, setNetworkOk] = useState(navigator.onLine);
  const [deviceInfo, setDeviceInfo] = useState<string>('Checking OS...');

  // Consent
  const [consentChecked, setConsentChecked] = useState(false);

  useEffect(() => {
    window.rankrDesktop?.getDeviceInfo().then((info) => {
      setDeviceInfo(`${info.platform} (${info.arch}) • ${info.cpus} CPUs • ${info.totalMemGb} GB RAM`);
    });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    if (authErr) {
      setError(authErr.message);
      return;
    }
    const { data } = await supabase.from('exams').select('*').order('starts_at', { ascending: true });
    setExams(data ?? []);
    setStep('exams');
  };

  const runSystemChecks = async () => {
    setError(null);
    setNetworkOk(navigator.onLine);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCameraOk(stream.getVideoTracks().length > 0);
      setMicOk(stream.getAudioTracks().length > 0);
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setError('Camera and microphone permissions are required for proctored examinations.');
    }
  };

  const handleAcceptConsentAndStart = async () => {
    if (!selectedExam || !consentChecked) return;
    const { data: authData } = await supabase.auth.getSession();
    const token = authData.session?.access_token;
    if (!token) return;

    const startRes = await fetch(`${apiUrl}/api/v1/exams/${selectedExam.id}/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const session = await startRes.json();
    if (!startRes.ok) {
      setError(session.message ?? 'Could not start exam session');
      return;
    }

    await fetch(`${apiUrl}/api/v1/proctoring/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        sessionId: session.id,
        policyVersion: '1.0',
        cameraConsented: true,
        microphoneConsented: true,
        screenConsented: true,
      }),
    });

    await window.rankrDesktop?.setFullscreen(true);
    setSessionId(session.id);
    setStep('active');
  };

  useEffect(() => {
    if (step !== 'active' || !sessionId) return;
    const logProctorEvent = async (
      eventType: 'window_blur' | 'fullscreen_exit',
      severity: 'low' | 'medium',
    ) => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      await fetch(`${apiUrl}/api/v1/proctoring/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sessionId, eventType, severity }),
      });
    };

    const unsubBlur = window.rankrDesktop?.onWindowBlur(() => logProctorEvent('window_blur', 'low'));
    const unsubFs = window.rankrDesktop?.onFullscreenExit(() =>
      logProctorEvent('fullscreen_exit', 'medium'),
    );
    return () => {
      unsubBlur?.();
      unsubFs?.();
    };
  }, [step, sessionId]);

  return (
    <div style={{ minHeight: '100vh', background: '#090d16', color: '#f8fafc', padding: 32, fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: '#60a5fa' }}>
        BIGOLABS RANKR — Desktop Examination Client
      </h1>
      <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>{deviceInfo}</p>

      {error && (
        <div style={{ marginTop: 16, padding: 12, background: '#450a0a', borderRadius: 8, color: '#fecaca' }}>
          {error}
        </div>
      )}

      {step === 'login' && (
        <form onSubmit={handleLogin} style={{ marginTop: 24, maxWidth: 380, display: 'grid', gap: 12 }}>
          <input
            type="email"
            required
            placeholder="Candidate Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ padding: 10, borderRadius: 8, background: '#111827', color: '#fff', border: '1px solid #334155' }}
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ padding: 10, borderRadius: 8, background: '#111827', color: '#fff', border: '1px solid #334155' }}
          />
          <button type="submit" style={{ padding: 10, borderRadius: 8, background: '#2563eb', color: '#fff', fontWeight: 600, border: 'none' }}>
            Sign In Securely
          </button>
        </form>
      )}

      {step === 'exams' && (
        <div style={{ marginTop: 24, maxWidth: 720 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>Assigned Examinations</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={async () => {
                  const { data } = await supabase
                    .from('exams')
                    .select('*')
                    .order('starts_at', { ascending: true });
                  setExams(data ?? []);
                }}
                style={{ padding: '6px 12px', borderRadius: 8, background: '#1e293b', color: '#fff', border: '1px solid #334155', fontSize: 12, cursor: 'pointer' }}
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={async () => {
                  await supabase.auth.signOut();
                  setExams([]);
                  setStep('login');
                }}
                style={{ padding: '6px 12px', borderRadius: 8, background: '#111827', color: '#94a3b8', border: '1px solid #334155', fontSize: 12, cursor: 'pointer' }}
              >
                Sign Out
              </button>
            </div>
          </div>

          <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
            {exams.length === 0 ? (
              <div style={{ padding: 20, borderRadius: 10, background: '#111827', border: '1px solid #1e293b', color: '#94a3b8', fontSize: 14, lineHeight: 1.6 }}>
                No examinations are currently assigned to your account or batches.
                <br />
                Once your Trainer or Organization Admin assigns an exam, click <strong>Refresh</strong> above.
              </div>
            ) : (
              exams.map((ex) => (
                <div key={ex.id} style={{ padding: 16, borderRadius: 10, background: '#111827', border: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{ex.title}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                      {ex.duration_minutes} mins • {ex.total_marks} marks
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExam(ex);
                      setStep('checks');
                    }}
                    style={{ padding: '8px 16px', borderRadius: 8, background: '#2563eb', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Select Exam
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {step === 'checks' && (
        <div style={{ marginTop: 24, maxWidth: 520 }}>
          <h2 style={{ fontSize: 18 }}>Pre-Exam Device &amp; Connectivity Checks</h2>
          <ul style={{ marginTop: 12, lineHeight: 2 }}>
            <li>Internet Connectivity: {networkOk ? 'Connected' : 'Offline'}</li>
            <li>Camera Permission: {cameraOk ? 'Verified' : 'Pending'}</li>
            <li>Microphone Permission: {micOk ? 'Verified' : 'Pending'}</li>
          </ul>
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <button type="button" onClick={runSystemChecks} style={{ padding: '8px 16px', borderRadius: 8, background: '#1e293b', color: '#fff', border: 'none' }}>
              Run Device Checks
            </button>
            <button
              type="button"
              disabled={!cameraOk || !micOk || !networkOk}
              onClick={() => setStep('consent')}
              style={{ padding: '8px 16px', borderRadius: 8, background: '#2563eb', color: '#fff', border: 'none', opacity: cameraOk && micOk && networkOk ? 1 : 0.5 }}
            >
              Continue to Monitoring Policy
            </button>
          </div>
        </div>
      )}

      {step === 'consent' && (
        <div style={{ marginTop: 24, maxWidth: 600 }}>
          <h2 style={{ fontSize: 18 }}>Examination Monitoring &amp; Privacy Policy</h2>
          <p style={{ marginTop: 10, fontSize: 14, color: '#cbd5e1', lineHeight: 1.6 }}>
            With your explicit consent, BIGOLABS RANKR monitors camera presence, microphone audio
            levels, fullscreen status, and periodic screenshots during this examination. Automated
            flags are advisory only and are reviewed by authorized human proctors.
          </p>
          <label style={{ display: 'flex', gap: 8, marginTop: 16, fontSize: 14 }}>
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
            />
            <span>I understand and explicitly consent to examination monitoring.</span>
          </label>
          <button
            type="button"
            disabled={!consentChecked}
            onClick={handleAcceptConsentAndStart}
            style={{ marginTop: 16, padding: '10px 20px', borderRadius: 8, background: '#2563eb', color: '#fff', border: 'none', fontWeight: 600, opacity: consentChecked ? 1 : 0.5 }}
          >
            Start Examination
          </button>
        </div>
      )}

      {step === 'active' && selectedExam && (
        <div style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 18 }}>Active Session: {selectedExam.title}</h2>
          <p style={{ color: '#94a3b8', fontSize: 13 }}>
            Session ID: {sessionId} • Fullscreen &amp; Proctoring active
          </p>
          <button
            type="button"
            onClick={async () => {
              await window.rankrDesktop?.setFullscreen(false);
              setStep('exams');
            }}
            style={{ marginTop: 16, padding: '8px 16px', borderRadius: 8, background: '#059669', color: '#fff', border: 'none' }}
          >
            Exit Active Session
          </button>
        </div>
      )}
    </div>
  );
}
