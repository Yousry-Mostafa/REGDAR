import Link from 'next/link';
import { SignedIn, SignedOut, SignInButton, SignUpButton } from '@clerk/nextjs';
import { Shield, Zap, Bell, Globe, FileText, Users, ArrowRight, Check } from 'lucide-react';

// ──────────────────────────────────────────────
// DATA
// ──────────────────────────────────────────────

const FEATURES = [
  {
    icon: Globe,
    title: 'Global Regulation Monitor',
    desc: 'Track 40+ regulators across EU, UK, US, APAC in real-time. Never miss a legislative update again.',
    color: 'from-blue-500 to-indigo-600',
  },
  {
    icon: Zap,
    title: 'AI Impact Mapping',
    desc: 'Our LLM automatically identifies which of your internal documents are affected by each regulatory change.',
    color: 'from-violet-500 to-purple-600',
  },
  {
    icon: Bell,
    title: 'Smart Alerts & Tasks',
    desc: 'Assign remediation tasks to team members with deadlines. Track progress and audit history automatically.',
    color: 'from-emerald-500 to-teal-600',
  },
  {
    icon: FileText,
    title: 'Document Intelligence',
    desc: 'Upload policies, procedures, and frameworks. Regdar keeps them mapped to the regulations that govern them.',
    color: 'from-amber-500 to-orange-600',
  },
  {
    icon: Users,
    title: 'Team Collaboration',
    desc: 'Invite your legal, risk, and operations teams. Role-based access ensures everyone sees what they need.',
    color: 'from-rose-500 to-pink-600',
  },
  {
    icon: Shield,
    title: 'Immutable Audit Trail',
    desc: 'Every action is logged and tamper-proof. Generate audit reports for regulators with a single click.',
    color: 'from-cyan-500 to-blue-600',
  },
];

const PLANS = [
  {
    name: 'Starter',
    price: '$49',
    period: '/month',
    description: 'Perfect for small compliance teams.',
    features: ['5 jurisdictions', '3 users', '50 documents', 'Email alerts', 'Audit log'],
    cta: 'Start for free',
    highlighted: false,
  },
  {
    name: 'Growth',
    price: '$149',
    period: '/month',
    description: 'For growing organizations with complex requirements.',
    features: [
      'Unlimited jurisdictions',
      '25 users',
      '500 documents',
      'AI impact mapping',
      'Slack & email alerts',
      'Priority support',
    ],
    cta: 'Start free trial',
    highlighted: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For large enterprises and regulated financial institutions.',
    features: [
      'Unlimited everything',
      'SSO & SAML',
      'Custom integrations',
      'Dedicated CSM',
      'SLA guarantee',
      'On-premise option',
    ],
    cta: 'Contact sales',
    highlighted: false,
  },
];

const STATS = [
  { value: '40+', label: 'Regulators monitored' },
  { value: '99.9%', label: 'Uptime SLA' },
  { value: '< 2 hrs', label: 'Avg. alert-to-task time' },
  { value: 'ISO 27001', label: 'Certified infrastructure' },
];

// ──────────────────────────────────────────────
// PAGE
// ──────────────────────────────────────────────

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* ── NAV ── */}
      <header className="fixed top-0 inset-x-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/60">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-xl font-bold tracking-tight">
            reg<span className="text-blue-400">dar</span>
          </span>
          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-400">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
            <a href="#about" className="hover:text-white transition-colors">About</a>
          </nav>
          <div className="flex items-center gap-3">
            <SignedIn>
              <Link
                href="/dashboard"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors"
              >
                Go to dashboard
              </Link>
            </SignedIn>
            <SignedOut>
              <SignInButton mode="modal">
                <button className="text-sm text-slate-400 hover:text-white transition-colors px-4 py-2">
                  Sign in
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors">
                  Get started free
                </button>
              </SignUpButton>
            </SignedOut>
          </div>
        </div>
      </header>

      {/* ── HERO ── */}
      <section className="relative pt-32 pb-24 px-6 overflow-hidden">
        {/* Background glow */}
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] rounded-full bg-blue-600/10 blur-3xl" />
          <div className="absolute top-32 right-0 w-[400px] h-[400px] rounded-full bg-violet-600/10 blur-3xl" />
        </div>

        <div className="max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-300 text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            Now monitoring EU AI Act — live
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight leading-none">
            Compliance that
            <br />
            <span className="bg-gradient-to-r from-blue-400 via-violet-400 to-cyan-400 bg-clip-text text-transparent">
              keeps up with the law
            </span>
          </h1>

          <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Regdar monitors global regulations 24/7, maps every change to your documents using AI,
            and routes remediation tasks to your team — automatically.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <SignedOut>
              <SignUpButton mode="modal">
                <button
                  id="hero-cta-signup"
                  className="group inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-all shadow-lg shadow-blue-600/30 hover:shadow-blue-500/40 hover:-translate-y-0.5"
                >
                  Start for free
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </SignUpButton>
            </SignedOut>
            <SignedIn>
              <Link
                href="/dashboard"
                className="group inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-all shadow-lg shadow-blue-600/30 hover:shadow-blue-500/40"
              >
                Go to dashboard <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </SignedIn>
            <a
              href="#features"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white font-semibold text-base transition-all"
            >
              See how it works
            </a>
          </div>
        </div>
      </section>

      {/* ── STATS STRIP ── */}
      <section id="about" className="py-12 border-y border-slate-800/60 bg-slate-900/30">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {STATS.map(({ value, label }) => (
            <div key={label}>
              <p className="text-3xl font-extrabold text-white">{value}</p>
              <p className="text-sm text-slate-500 mt-1">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-extrabold tracking-tight">Everything you need to stay compliant</h2>
            <p className="text-slate-400 max-w-xl mx-auto">
              A single platform that replaces spreadsheets, email threads, and expensive consultants.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, desc, color }) => (
              <div
                key={title}
                className="group relative rounded-2xl border border-slate-800 bg-slate-900/50 p-6 hover:border-slate-700 transition-all hover:-translate-y-1 cursor-default"
              >
                <div className={`inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br ${color} mb-4`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">{title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="py-24 px-6 bg-slate-900/40 border-y border-slate-800/60">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <h2 className="text-4xl font-extrabold tracking-tight">How Regdar works</h2>
            <p className="text-slate-400">From new regulation to resolved task in minutes, not weeks.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Connector line */}
            <div className="hidden md:block absolute top-8 left-1/6 right-1/6 h-px bg-gradient-to-r from-transparent via-blue-600/40 to-transparent" />

            {[
              { step: '01', title: 'Regulation published', desc: 'Regdar detects the update from official regulatory sources within minutes.' },
              { step: '02', title: 'AI maps the impact', desc: 'Our model identifies every document in your library that needs updating.' },
              { step: '03', title: 'Tasks auto-assigned', desc: 'Owners receive task assignments with context, deadlines, and instructions.' },
            ].map(({ step, title, desc }) => (
              <div key={step} className="text-center space-y-3">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-800 border border-slate-700 text-blue-400 text-xl font-bold">
                  {step}
                </div>
                <h3 className="text-base font-semibold text-white">{title}</h3>
                <p className="text-sm text-slate-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ── */}
      <section id="pricing" className="py-24 px-6">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <h2 className="text-4xl font-extrabold tracking-tight">Simple, transparent pricing</h2>
            <p className="text-slate-400">No per-seat surprises. All plans include a 14-day free trial.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-2xl border p-8 space-y-6 transition-all
                  ${plan.highlighted
                    ? 'border-blue-500 bg-gradient-to-b from-blue-600/10 to-slate-900 shadow-2xl shadow-blue-600/20 -mt-4'
                    : 'border-slate-800 bg-slate-900/50'
                  }`}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className="px-4 py-1 rounded-full text-xs font-semibold bg-blue-600 text-white">Most popular</span>
                  </div>
                )}

                <div>
                  <h3 className="text-base font-semibold text-slate-300">{plan.name}</h3>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold text-white">{plan.price}</span>
                    {plan.period && <span className="text-slate-400 text-sm">{plan.period}</span>}
                  </div>
                  <p className="text-xs text-slate-500 mt-2">{plan.description}</p>
                </div>

                <ul className="space-y-2">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-300">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>

                <SignedOut>
                  <SignUpButton mode="modal">
                    <button
                      id={`pricing-cta-${plan.name.toLowerCase()}`}
                      className={`w-full py-3 rounded-xl font-semibold text-sm transition-all
                        ${plan.highlighted
                          ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30'
                          : 'border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                    >
                      {plan.cta}
                    </button>
                  </SignUpButton>
                </SignedOut>
                <SignedIn>
                  <Link
                    href="/dashboard/settings/billing"
                    className={`block w-full py-3 rounded-xl font-semibold text-sm text-center transition-all
                      ${plan.highlighted
                        ? 'bg-blue-600 hover:bg-blue-500 text-white'
                        : 'border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                  >
                    {plan.cta}
                  </Link>
                </SignedIn>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="py-24 px-6 border-t border-slate-800/60">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <h2 className="text-4xl font-extrabold tracking-tight">
            Ready to get ahead of compliance?
          </h2>
          <p className="text-slate-400 text-lg">
            Join compliance teams who use Regdar to stay ahead of regulatory change — not behind it.
          </p>
          <SignedOut>
            <SignUpButton mode="modal">
              <button
                id="footer-cta-signup"
                className="group inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-all shadow-lg shadow-blue-600/30"
              >
                Create a free account
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </SignUpButton>
          </SignedOut>
          <SignedIn>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base transition-all"
            >
              Go to dashboard <ArrowRight className="w-4 h-4" />
            </Link>
          </SignedIn>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="py-8 px-6 border-t border-slate-800/60 text-center text-sm text-slate-600">
        <p>© {new Date().getFullYear()} Regdar. All rights reserved.</p>
      </footer>
    </div>
  );
}
