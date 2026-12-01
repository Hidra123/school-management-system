"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import AuthLoginForm from "@/components/auth/AuthLoginForm";
import { cls } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

type Slide = { image: string; fallback: string; title: string; text: string };

// Photos are placed by the owner in /public/welcome/ (slide-1.jpg ... slide-5.jpg).
// If a photo is missing, the gradient behind it is shown, so the page always looks good.
const SLIDES: Slide[] = [
  {
    image: "/welcome/slide-1.jpg",
    fallback: "linear-gradient(135deg,#0b1a4a 0%,#2845b5 55%,#06b6d4 100%)",
    title: "Run Your Whole School From One Place",
    text: "Students, teachers, classes, attendance, exams and reports, together in ORSMS.",
  },
  {
    image: "/welcome/slide-2.jpg",
    fallback: "linear-gradient(135deg,#1b0f4d 0%,#5b3fd0 55%,#2845b5 100%)",
    title: "Know Every Student's Progress",
    text: "Record scores, publish results and print neat A4 report cards for the whole class.",
  },
  {
    image: "/welcome/slide-3.jpg",
    fallback: "linear-gradient(135deg,#071e3d 0%,#0e7490 55%,#2845b5 100%)",
    title: "Attendance and Timetables, Simplified",
    text: "Daily attendance, clear reports and class timetables that everyone can follow.",
  },
  {
    image: "/welcome/slide-4.jpg",
    fallback: "linear-gradient(135deg,#0b1a4a 0%,#6d3df5 60%,#06b6d4 100%)",
    title: "Teachers Plan and Record With Ease",
    text: "Lesson plans and subject logbooks ready to print, built from your own assignments.",
  },
  {
    image: "/welcome/slide-5.jpg",
    fallback: "linear-gradient(135deg,#102a6b 0%,#2845b5 50%,#7c3aed 100%)",
    title: "Built for Tanzanian Schools",
    text: "A modern, secure system that helps your school stay organised and confident.",
  },
];

type Quote = { text: string; author: string; source: string };

// Each quotation was checked against published sources. Wording follows the original speech.
const QUOTES: Quote[] = [
  {
    text: "Education is the most powerful weapon we can use to change the world.",
    author: "Nelson Mandela",
    source: "Launch of Mindset Network, Johannesburg, 16 July 2003",
  },
  {
    text: "One child, one teacher, one book, and one pen can change the world.",
    author: "Malala Yousafzai",
    source: "Address to the UN Youth Assembly, New York, 12 July 2013",
  },
  {
    text: "Education has to increase men's physical and mental freedom - to increase their control over themselves, their own lives, and the environment in which they live.",
    author: "Julius K. Nyerere",
    source: "\"Adult Education and Development\", Dar es Salaam, 1976",
  },
];

const FEATURES = [
  { icon: "🎓", title: "Student Management", text: "Admit, import and organise every student with automatic admission numbers." },
  { icon: "👩🏾‍🏫", title: "Teacher Management", text: "Create teacher accounts and assign subjects and classes in a few clicks." },
  { icon: "🏫", title: "Classes and Subjects", text: "Set up classes, class teachers and subjects, including optional subjects." },
  { icon: "📅", title: "Attendance", text: "Take daily attendance and follow trends, risks and monthly reports." },
  { icon: "🗓️", title: "Timetable", text: "Build clear class and teacher timetables without clashes." },
  { icon: "📝", title: "Exams and Report Cards", text: "Collect scores, publish results and print A4 report cards for each class." },
  { icon: "📘", title: "Lesson Plans and Logbook", text: "Prepare lesson plans and subject logbooks that are ready to print." },
  { icon: "🌟", title: "Student Behaviour", text: "Class teachers record behaviour that appears on the report card." },
  { icon: "🔄", title: "Duty and Year Progression", text: "Track teacher-on-duty reports and move students up each academic year." },
];

const BENEFITS = [
  { icon: "🗂️", title: "Better administration", text: "Students, teachers and classes live in one organised system." },
  { icon: "📚", title: "Reliable academic records", text: "Scores and results are stored safely and are easy to find." },
  { icon: "🧑🏾‍🏫", title: "Less paperwork for teachers", text: "Plans, logbooks and registers are prepared in minutes, not hours." },
  { icon: "🖨️", title: "Professional reporting", text: "Print clean attendance and exam reports whenever you need them." },
];

const NAV = [
  { href: "#home", label: "Home" },
  { href: "#about", label: "About" },
  { href: "#features", label: "Features" },
  { href: "#philosophy", label: "Our Philosophy" },
  { href: "#contact", label: "Contact" },
];

type PublicInfo = {
  schoolName: string;
  councilName: string;
  motto: string;
  logo: string;
  counts: { students: number; teachers: number; classes: number; subjects: number };
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function supportsIntersectionObserver(): boolean {
  return "IntersectionObserver" in window;
}

/** Fades content in once it scrolls into view. */
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!supportsIntersectionObserver()) {
      const frame = window.requestAnimationFrame(() => setOn(true));
      return () => window.cancelAnimationFrame(frame);
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: on ? `${delay}ms` : "0ms" }}
      className={cls(
        "transition-all duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none",
        on ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Counts up to a number when it becomes visible. null = data not available. */
function Counter({ value }: { value: number | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (value === null) return;
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion() || !supportsIntersectionObserver()) {
      const frame = window.requestAnimationFrame(() => setShown(value));
      return () => window.cancelAnimationFrame(frame);
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const duration = 1400;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);

  return <span ref={ref}>{value === null ? "-" : shown.toLocaleString("en-US")}</span>;
}

/** Auto-rotating carousel state with manual controls. */
function useCarousel(length: number, intervalMs: number) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || length < 2 || prefersReducedMotion()) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % length), intervalMs);
    return () => window.clearInterval(id);
  }, [paused, length, intervalMs, index]);

  return {
    index,
    setPaused,
    goTo: (i: number) => setIndex(i),
    next: () => setIndex((i) => (i + 1) % length),
    prev: () => setIndex((i) => (i - 1 + length) % length),
  };
}

function ArrowButton({ dir, onClick, label }: { dir: "left" | "right"; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-full border border-white/30 bg-white/10 text-xl text-white backdrop-blur transition hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
    >
      {dir === "left" ? "‹" : "›"}
    </button>
  );
}

function Dots({ count, active, onPick, label }: { count: number; active: number; onPick: (i: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-2" role="tablist" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === active}
          aria-label={`${label} ${i + 1}`}
          onClick={() => onPick(i)}
          className={cls(
            "h-2.5 rounded-full transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300",
            i === active ? "w-8 bg-cyan-300" : "w-2.5 bg-white/50 hover:bg-white/80",
          )}
        />
      ))}
    </div>
  );
}

function Logo({ light, src }: { light?: boolean; src?: string }) {
  return (
    <span className="flex items-center gap-3">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-10 w-10 rounded-xl bg-white object-contain p-0.5 shadow" />
      ) : (
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#2845b5] to-[#7c3aed] text-xl text-white shadow-lg shadow-blue-900/20">
          🎓
        </span>
      )}
      <span className="leading-tight">
        <span className={cls("block text-2xl font-black tracking-tight", light ? "text-white" : "text-white")}>ORSMS</span>
        <span className={cls("block text-[11px] font-semibold", light ? "text-slate-200" : "text-blue-100")}>
          Smart Education. Better Future.
        </span>
      </span>
    </span>
  );
}

function AccessAction({
  signedIn,
  href,
  onLogin,
  className,
  tabIndex,
  children,
}: {
  signedIn: boolean;
  href: string;
  onLogin: () => void;
  className: string;
  tabIndex?: number;
  children: ReactNode;
}) {
  if (signedIn) {
    return (
      <Link href={href} className={className} tabIndex={tabIndex}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onLogin}
      aria-haspopup="dialog"
      className={className}
      tabIndex={tabIndex}
    >
      {children}
    </button>
  );
}

function StaffLoginModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 px-4 py-8 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="staff-login-title"
        className="relative w-full max-w-lg rounded-3xl border border-white/30 bg-slate-900/65 p-4 text-white shadow-2xl backdrop-blur-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute right-6 top-6 z-10 grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-white/10 text-lg text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          ×
        </button>
        <div className="mb-5 pr-12">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">ORSMS secure portal</p>
          <h2 id="staff-login-title" className="mt-1 text-2xl font-extrabold text-white">Staff Login</h2>
        </div>
        <AuthLoginForm appearance="glass" />
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function WelcomePage() {
  const { user, loading } = useAuth();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const hero = useCarousel(SLIDES.length, 6000);
  const quotes = useCarousel(QUOTES.length, 8000);
  const closeLogin = useCallback(() => setLoginOpen(false), []);

  // Smooth scrolling for the in-page menu (only while this page is open).
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.scrollBehavior;
    root.style.scrollBehavior = "smooth";
    return () => {
      root.style.scrollBehavior = before;
    };
  }, []);

  // Public, read-only numbers + school name. If it fails, the page still works.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-stats")
      .then((r) => (r.ok ? (r.json() as Promise<PublicInfo>) : null))
      .then((d) => {
        if (!cancelled && d && d.counts) setInfo(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = !loading && Boolean(user);
  const accessHref = user?.role === "admin" ? "/admin" : "/";
  const accessLabel = signedIn ? "Go to Dashboard" : "Staff Login";
  const schoolName = info?.schoolName || "ORSMS";
  const counts = info?.counts;

  const stats = [
    { label: "Students", value: counts ? counts.students : null, icon: "🎓" },
    { label: "Teachers", value: counts ? counts.teachers : null, icon: "👩🏾‍🏫" },
    { label: "Classes", value: counts ? counts.classes : null, icon: "🏫" },
    { label: "Subjects", value: counts ? counts.subjects : null, icon: "📚" },
  ];

  return (
    <div className="bg-[#f4f7ff] text-slate-800">
      {/* ---------------- Navigation ---------------- */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-gradient-to-r from-[#0755c9] via-[#1736b8] to-[#7900e8] text-white shadow-lg">
        <div className="mx-auto flex h-[76px] max-w-[1500px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#home" aria-label="ORSMS home">
            <Logo src={info?.logo} />
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="rounded-lg px-3 py-2 text-sm font-bold text-white transition hover:bg-white/15 hover:text-cyan-200"
              >
                {n.label}
              </a>
            ))}
            <AccessAction
              signedIn={signedIn}
              href={accessHref}
              onLogin={() => setLoginOpen(true)}
              className="ml-3 rounded-full bg-gradient-to-r from-[#4d00c8] to-[#0087e8] px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
            >
              {accessLabel}
            </AccessAction>
          </nav>

          <button
            type="button"
            className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 text-2xl text-[#0b1a4a] lg:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>

        {menuOpen && (
          <nav id="mobile-menu" className="border-t border-slate-200 bg-white px-4 pb-4 pt-2 lg:hidden" aria-label="Mobile">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-3 text-base font-semibold text-slate-700 hover:bg-[#eef2ff]"
              >
                {n.label}
              </a>
            ))}
            <AccessAction
              signedIn={signedIn}
              href={accessHref}
              onLogin={() => setLoginOpen(true)}
              className="mt-2 block rounded-xl bg-gradient-to-r from-[#2845b5] to-[#7c3aed] px-5 py-3 text-center text-base font-bold text-white"
            >
              {accessLabel}
            </AccessAction>
          </nav>
        )}
      </header>

      {/* ---------------- Hero slider ---------------- */}
      <section
        id="home"
        className="relative h-[360px] min-h-[340px] max-h-[520px] scroll-mt-20 overflow-hidden bg-[#071b58] sm:h-[390px] lg:h-[430px]"
        aria-roledescription="carousel"
        aria-label="School highlights"
        onMouseEnter={() => hero.setPaused(true)}
        onMouseLeave={() => hero.setPaused(false)}
        onFocus={() => hero.setPaused(true)}
        onBlur={() => hero.setPaused(false)}
      >
        {SLIDES.map((s, i) => (
          <div
            key={s.image}
            aria-hidden={i !== hero.index}
            className={cls(
              "absolute inset-0 transition-[opacity,visibility] duration-1000",
              i === hero.index ? "visible opacity-100" : "invisible opacity-0",
            )}
            style={{
              backgroundImage: `linear-gradient(90deg, rgba(3,12,42,0.88) 0%, rgba(3,12,42,0.58) 48%, rgba(3,12,42,0.08) 100%), url(${s.image}), ${s.fallback}`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="mx-auto flex h-full max-w-[1320px] items-center px-6 sm:px-8 lg:px-12">
              <div className="max-w-2xl">
                <p className="mb-3 inline-block rounded-full border border-white/30 bg-white/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-cyan-100">
                  {schoolName}
                </p>
                <h1 className="max-w-2xl text-3xl font-black leading-[1.08] text-white drop-shadow-lg sm:text-4xl lg:text-[46px]">{s.title}</h1>
                <p className="mt-4 max-w-xl text-base font-semibold text-white sm:text-xl">{s.text}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <AccessAction
                    signedIn={signedIn}
                    href={accessHref}
                    onLogin={() => setLoginOpen(true)}
                    className="rounded-full bg-gradient-to-r from-[#7200df] to-[#087ee8] px-7 py-3 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
                    tabIndex={i === hero.index ? 0 : -1}
                  >
                    {accessLabel}
                  </AccessAction>
                  <a
                    href="#features"
                    tabIndex={i === hero.index ? 0 : -1}
                    className="rounded-full border-2 border-white/80 bg-black/15 px-7 py-3 text-sm font-extrabold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Explore Features
                  </a>
                </div>
              </div>
            </div>
          </div>
        ))}

        <div className="absolute inset-x-0 bottom-4 mx-auto flex max-w-7xl items-center justify-center px-4">
          <Dots count={SLIDES.length} active={hero.index} onPick={hero.goTo} label="Slide" />
          <div className="flex gap-3">
            <ArrowButton dir="left" onClick={hero.prev} label="Previous slide" />
            <ArrowButton dir="right" onClick={hero.next} label="Next slide" />
          </div>
        </div>
      </section>

      {/* ---------------- Philosophy ---------------- */}
      <section
        id="philosophy"
        className="scroll-mt-20 bg-gradient-to-r from-[#f4f5ff] via-white to-[#f1efff] px-4 py-5 text-[#101b49] shadow-inner sm:px-6 lg:px-8"
        onMouseEnter={() => quotes.setPaused(true)}
        onMouseLeave={() => quotes.setPaused(false)}
      >
        <div className="mx-auto max-w-6xl text-center">
          <Reveal>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#6413d2]">Our Philosophy</p>
            <h2 className="sr-only">Words That Guide Great Schools</h2>
          </Reveal>

          <div className="mt-10 grid" aria-roledescription="carousel" aria-label="Education quotations">
            {QUOTES.map((q, i) => (
              <figure
                key={q.author}
                aria-hidden={i !== quotes.index}
                className={cls(
                  "col-start-1 row-start-1 flex flex-col items-center justify-center px-2 transition-[opacity,visibility] duration-700",
                  i === quotes.index ? "visible opacity-100" : "invisible opacity-0",
                )}
              >
                <span className="text-6xl font-black leading-none text-[#6413d2]" aria-hidden="true">“</span>
                <blockquote className="mt-1 text-lg font-semibold italic leading-relaxed text-[#111827] sm:text-xl md:text-2xl">
                  {q.text}
                </blockquote>
                <figcaption className="mt-6">
                  <span className="block text-base font-bold italic text-[#6413d2]">{q.author}</span>
                  <span className="mt-1 block text-xs text-slate-500">{q.source}</span>
                </figcaption>
              </figure>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-center gap-5">
            <ArrowButton dir="left" onClick={quotes.prev} label="Previous quotation" />
            <Dots count={QUOTES.length} active={quotes.index} onPick={quotes.goTo} label="Quotation" />
            <ArrowButton dir="right" onClick={quotes.next} label="Next quotation" />
          </div>
        </div>
      </section>

      {/* ---------------- Features ---------------- */}
      <section id="features" className="scroll-mt-20 bg-white px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-[#7c3aed]">Key Features</p>
            <h2 className="mt-2 text-3xl font-extrabold text-[#0b1a4a] sm:text-4xl">Everything ORSMS Needs</h2>
            <p className="mt-2 text-sm text-slate-600">Simple tools for administrators and teachers, working together.</p>
          </Reveal>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 90}>
                <div className="h-full rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-[#f6f8ff] p-5 text-center shadow-md transition hover:-translate-y-1 hover:border-[#c5d4ff] hover:shadow-xl">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#e0e9ff] to-[#ece4ff] text-3xl">
                    {f.icon}
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-[#0b1a4a]">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- About & benefits ---------------- */}
      <section id="about" className="scroll-mt-16 bg-white px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <p className="text-sm font-bold uppercase tracking-widest text-[#7c3aed]">About ORSMS</p>
            <h2 className="mt-2 text-3xl font-extrabold text-[#0b1a4a] sm:text-4xl">
              A Smarter Way to Manage ORSMS
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              ORSMS brings the daily work of a school into one secure place, so leaders spend less time on paperwork
              and more time on learning.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                "Each person sees only what their role allows.",
                "Records are kept safely online and are always up to date.",
                "Works on a computer, tablet or phone.",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 text-slate-700">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#06b6d4] text-sm font-bold text-white">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>

          <div className="grid gap-4 sm:grid-cols-2">
            {BENEFITS.map((b, i) => (
              <Reveal key={b.title} delay={i * 100}>
                <div className="h-full rounded-2xl bg-gradient-to-br from-[#f4f7ff] to-[#f1ecff] p-5 ring-1 ring-[#dfe8ff]">
                  <div className="text-3xl">{b.icon}</div>
                  <h3 className="mt-3 font-bold text-[#0b1a4a]">{b.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{b.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Statistics ---------------- */}
      <section className="bg-gradient-to-r from-[#0755c9] via-[#101c78] to-[#5600c9] px-4 py-7 sm:px-6 lg:px-8" aria-label="School statistics">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="border-r border-white/50 px-3 py-2 text-center last:border-0">
                <div className="text-3xl sm:text-4xl" aria-hidden="true">{s.icon}</div>
                <div className="mt-1 text-3xl font-black text-yellow-300 sm:text-4xl">
                  <Counter value={s.value} />
                </div>
                <div className="mt-1 text-sm font-bold text-white">{s.label}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-[11px] text-blue-100">Live totals from this school&apos;s records.</p>
        </div>
      </section>

      {/* ---------------- Call to action ---------------- */}
      <section className="bg-gradient-to-r from-[#6b00df] via-[#0755c9] to-[#087ee8] px-4 py-8 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
            <h2 className="text-3xl font-extrabold text-white sm:text-4xl">Ready to Transform ORSMS?</h2>
            <p className="mt-2 max-w-xl text-base font-semibold text-blue-100">
              Sign in and start managing students, teachers, exams and reports today.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <AccessAction
                signedIn={signedIn}
                href={accessHref}
                onLogin={() => setLoginOpen(true)}
                className="rounded-xl bg-white px-8 py-3.5 text-base font-bold text-[#2845b5] shadow-lg transition hover:bg-[#eef2ff]"
              >
                Get Started
              </AccessAction>
              <AccessAction
                signedIn={signedIn}
                href={accessHref}
                onLogin={() => setLoginOpen(true)}
                className="rounded-xl border border-white/50 bg-white/10 px-8 py-3.5 text-base font-bold text-white transition hover:bg-white/20"
              >
                {accessLabel}
              </AccessAction>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------------- Footer / Contact ---------------- */}
      <footer id="contact" className="scroll-mt-20 bg-[#061638] px-4 pb-7 pt-8 text-slate-300 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
          <div>
            <Logo light src={info?.logo} />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
              {info?.motto || "Simple, secure school management for Tanzanian schools."}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Quick Links</h3>
            <ul className="mt-4 space-y-2 text-sm">
              {NAV.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="transition hover:text-cyan-300">{n.label}</a>
                </li>
              ))}
              <li>
                <AccessAction
                  signedIn={signedIn}
                  href={accessHref}
                  onLogin={() => setLoginOpen(true)}
                  className="transition hover:text-cyan-300"
                >
                  {accessLabel}
                </AccessAction>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">Contact</h3>
            <p className="mt-4 text-sm font-semibold text-white">{info?.schoolName || "ORSMS"}</p>
            {info?.councilName && <p className="text-sm text-slate-400">{info.councilName}</p>}
            <p className="mt-3 text-sm text-slate-400">
              Need an account or help signing in? Please contact your school administrator.
            </p>
          </div>
        </div>

        <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} ORSMS. All rights reserved.</p>
          <p className="flex gap-4">
            <span title="Coming soon">Privacy Policy</span>
            <span title="Coming soon">Terms of Use</span>
          </p>
        </div>
      </footer>
      {loginOpen && <StaffLoginModal onClose={closeLogin} />}
    </div>
  );
}
