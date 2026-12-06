import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  Lock,
  Monitor,
  Shield,
  Terminal,
  Users,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800/80 dark:bg-[#090d16]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">BIGOLABS RANKR</span>
              <span className="ml-2 hidden rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-700 sm:inline-block dark:bg-blue-950 dark:text-blue-300">
                Enterprise
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-300">
            <a href="#platform" className="hover:text-blue-600 dark:hover:text-blue-400">
              Platform
            </a>
            <a href="#security" className="hover:text-blue-600 dark:hover:text-blue-400">
              Security & Proctoring
            </a>
            <a href="#desktop" className="hover:text-blue-600 dark:hover:text-blue-400">
              Desktop App
            </a>
            <Link href="/dashboard" className="hover:text-blue-600 dark:hover:text-blue-400">
              Portals
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/auth/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Sign In
            </Link>
            <Link
              href="/auth/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-6 py-20 lg:py-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300">
            <span>Developed by BIG-O Labs</span>
            <span className="text-blue-400">•</span>
            <span>Multi-Tenant SaaS Assessment Infrastructure</span>
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
            Enterprise Online Coding Assessments &amp; Secure Examinations
          </h1>
          <p className="mt-6 text-lg leading-8 text-slate-600 dark:text-slate-300">
            Built for Universities, Schools, Training Institutes, and Corporate Engineering Teams.
            Evaluate candidates in isolated sandboxes with C, C++, Java, Python, and JavaScript,
            backed by privacy-first proctoring and a dedicated desktop exam client.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/auth/register"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-blue-700"
            >
              Create Candidate Account <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#desktop"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-blue-600" />
              Download Desktop Exam App
            </a>
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section
        id="platform"
        className="border-t border-slate-200 bg-slate-50/70 py-20 dark:border-slate-800 dark:bg-slate-950/50"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight">
              Complete Multi-Role Examination Architecture
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Dedicated dashboards and strict Row Level Security isolation for every stakeholder.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: <Code2 className="h-5 w-5 text-blue-600" />,
                title: 'Monaco IDE & 5 Languages',
                desc: 'Full Monaco Editor with C, C++, Java, Python, and JavaScript, custom input runs, autosave, and question review flags.',
              },
              {
                icon: <Cpu className="h-5 w-5 text-blue-600" />,
                title: 'Isolated Sandbox Workers',
                desc: 'Untrusted candidate code executes inside isolated Judge0 containers with strict CPU/memory limits. Hidden test cases never leave the server.',
              },
              {
                icon: <Building2 className="h-5 w-5 text-blue-600" />,
                title: 'Multi-Tenant SaaS Isolation',
                desc: 'Universities, training institutes, and enterprises operate in isolated tenants enforced by NestJS guards and Supabase RLS.',
              },
              {
                icon: <Shield className="h-5 w-5 text-blue-600" />,
                title: 'Privacy-First Proctoring',
                desc: 'Explicit informed consent, device checks, focus/fullscreen events, and human-reviewed timelines—AI flags never auto-convict.',
              },
              {
                icon: <Monitor className="h-5 w-5 text-blue-600" />,
                title: 'Cross-Platform Desktop Client',
                desc: 'Dedicated Electron exam application for Windows, macOS, and Linux with pre-exam system verification and resilient sync.',
              },
              {
                icon: <Users className="h-5 w-5 text-blue-600" />,
                title: '4 Role-Based Dashboards',
                desc: 'Purpose-built portals for Students, Trainers, Organization Admins, and Super Admins with verifiable certificates.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60">
                  {item.icon}
                </div>
                <h3 className="text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Desktop App Section */}
      <section id="desktop" className="border-t border-slate-200 py-20 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                Secure Desktop Client
              </span>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">
                BIGOLABS RANKR Desktop Examination App
              </h2>
              <p className="mt-4 text-slate-600 dark:text-slate-400">
                Candidates register on the web portal, download the signed desktop client for their
                OS, complete automated camera/microphone/network checks, review the monitoring
                policy, and attend proctored coding exams.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Windows (x64), macOS (Universal), and Linux (AppImage / deb)',
                  'Explicit camera, microphone, and screen consent before session start',
                  'Automatic local & cloud autosave with final submission synchronization',
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              id="security"
              className="rounded-2xl border border-slate-200 bg-slate-50 p-8 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-blue-600">
                <Lock className="h-4 w-4" />
                <span>Download Installers</span>
              </div>
              <div className="space-y-3">
                {[
                  { os: 'Windows 10 / 11 (x64)', ext: '.exe Installer' },
                  { os: 'macOS 13+ (Apple Silicon & Intel)', ext: '.dmg Universal' },
                  { os: 'Linux (Ubuntu / Fedora)', ext: '.AppImage' },
                ].map((pkg) => (
                  <div
                    key={pkg.os}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div>
                      <div className="text-sm font-semibold">{pkg.os}</div>
                      <div className="text-xs text-slate-500">{pkg.ext}</div>
                    </div>
                    <Link
                      href="/dashboard/student"
                      className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Portal Download
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800">
        © {new Date().getFullYear()} BIG-O Labs. All rights reserved. BIGOLABS RANKR Enterprise
        Platform.
      </footer>
    </div>
  );
}
