"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import AuthLoginForm from "@/components/auth/AuthLoginForm";
import "./orsms-landing.css";

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const SLIDE_COUNT = 10;
const SLIDES = Array.from({ length: SLIDE_COUNT }, (_, i) => `/welcome/orsms-slide-${i + 1}.webp`);

const QUOTES: [string, string][] = [
  ["Education is the most powerful weapon which you can use to change the world.", "Nelson Mandela"],
  ["Education is not a privilege; it is a right.", "Mwl. Julius K. Nyerere"],
  ["Education is not preparation for life; education is life itself.", "John Dewey"],
  ["I never teach my pupils, I only attempt to provide the conditions in which they can learn.", "Albert Einstein"],
  ["Tell me and I forget. Teach me and I remember. Involve me and I learn.", "Benjamin Franklin"],
  [
    "Education either functions as an instrument which is used to facilitate integration into the logic of the present system and bring about conformity, or it becomes the practice of freedom.",
    "Paulo Freire",
  ],
  ["Educating the mind without educating the heart is no education at all.", "Aristotle"],
  ["The beautiful thing about learning is that no one can take it away from you.", "B. B. King"],
  ["Education is the key to unlock the golden door of freedom.", "George Washington Carver"],
];
const QUOTE_MS = 7000;

const NAV = [
  { href: "#home", label: "Home", icon: "fa-house" },
  { href: "#quote", label: "About", icon: "fa-user-tie" },
  { href: "#features", label: "Features", icon: "fa-shapes" },
  { href: "#stats", label: "Our Philosophy", icon: "fa-book-open" },
  { href: "#footer", label: "Contact", icon: "fa-envelope" },
];

type Counts = { students: number; teachers: number; classes: number; subjects: number };

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function BrandMark() {
  return (
    <div className="brand-mark">
      <svg viewBox="0 0 80 65" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M40 4 70 17 40 30 10 17 40 4Z" fill="white" />
        <path d="M18 23v15c13 11 31 11 44 0V23L40 35 18 23Z" fill="#EAF3FF" />
        <path d="M9 48c12-7 24-7 31 0 7-7 19-7 31 0v10c-12-7-24-7-31 0-7-7-19-7-31 0V48Z" fill="white" />
        <path d="M40 35v22" stroke="#0C55B8" strokeWidth="2" />
      </svg>
    </div>
  );
}

function BrandText() {
  return (
    <div>
      <div className="brand-name">ORSMS</div>
      <div className="brand-tag">Smart Education. Better Future.</div>
    </div>
  );
}

/** Opens the glass login popup, or goes straight to the dashboard when already signed in. */
function AccessButton({
  signedIn,
  dashboardHref,
  onLogin,
  className,
  children,
  signedInChildren,
}: {
  signedIn: boolean;
  dashboardHref: string;
  onLogin: () => void;
  className: string;
  children: ReactNode;
  signedInChildren?: ReactNode;
}) {
  if (signedIn) {
    return (
      <Link href={dashboardHref} className={className}>
        {signedInChildren ?? children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onLogin} aria-haspopup="dialog" className={className}>
      {children}
    </button>
  );
}

/** Glass popup that holds the staff login form. Rendered outside the .orsms wrapper. */
function StaffLoginModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#061943]/55 px-4 py-8 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="staff-login-title"
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-white/25 via-white/10 to-white/5 p-5 text-white shadow-[0_25px_80px_rgba(3,19,51,0.55)] backdrop-blur-2xl sm:p-7"
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-sky-400/40 blur-3xl" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute right-5 top-5 z-10 grid h-9 w-9 place-items-center rounded-full border border-white/30 bg-white/15 text-lg text-white transition hover:bg-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300"
        >
          ×
        </button>

        <div className="relative mb-5 pr-12">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-yellow-200">ORSMS secure portal</p>
          <h2 id="staff-login-title" className="mt-1 text-2xl font-extrabold text-white">
            Staff Login
          </h2>
        </div>
        <div className="relative">
          <AuthLoginForm appearance="glass" />
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function WelcomePage() {
  const { user } = useAuth();
  const signedIn = !!user;
  const dashboardHref = user?.role === "admin" ? "/admin" : "/";

  const [slide, setSlide] = useState(0);
  const [slideTimer, setSlideTimer] = useState(0);
  const [quote, setQuote] = useState(0);
  const [quoteTimer, setQuoteTimer] = useState(0);
  const [quotePaused, setQuotePaused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);

  const openLogin = useCallback(() => {
    setMenuOpen(false);
    setLoginOpen(true);
  }, []);
  const closeLogin = useCallback(() => setLoginOpen(false), []);

  // Auto-advance the photo slider (the timer restarts after every manual change).
  useEffect(() => {
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDE_COUNT), 5000);
    return () => clearInterval(id);
  }, [slideTimer]);

  const goSlide = (index: number) => {
    setSlide((index + SLIDE_COUNT) % SLIDE_COUNT);
    setSlideTimer((t) => t + 1);
  };

  // Auto-slide the quotes; hovering pauses, any manual change restarts the timer.
  useEffect(() => {
    if (quotePaused) return;
    const id = setInterval(() => setQuote((q) => (q + 1) % QUOTES.length), QUOTE_MS);
    return () => clearInterval(id);
  }, [quoteTimer, quotePaused]);

  const goQuote = (index: number) => {
    setQuote((index + QUOTES.length) % QUOTES.length);
    setQuoteTimer((t) => t + 1);
  };

  // Smooth scrolling for the in-page menu (only while this page is open).
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.scrollBehavior;
    root.style.scrollBehavior = "smooth";
    return () => {
      root.style.scrollBehavior = before;
    };
  }, []);

  // Real totals from the school database (public, read-only).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.counts) setCounts(data.counts as Counts);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const stat = (value: number | undefined) => (value === undefined ? "–" : value.toLocaleString());

  const staffLabel = (
    <>
      <i className="fa-solid fa-lock" /> Staff Login
    </>
  );
  const dashLabel = (
    <>
      <i className="fa-solid fa-gauge" /> Dashboard
    </>
  );

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Playfair+Display:wght@700;800&display=swap"
        precedence="default"
      />
      <link
        rel="stylesheet"
        href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css"
        precedence="default"
      />

      <div className="orsms">
        <div className="page">
          <header>
            <div className="nav">
              <a className="brand" href="#home" aria-label="ORSMS Home">
                <BrandMark />
                <BrandText />
              </a>
              <nav className="navlinks" aria-label="Main navigation">
                {NAV.map((n, i) => (
                  <a key={n.href} className={i === 0 ? "active" : undefined} href={n.href}>
                    <i className={`fa-solid ${n.icon}`} /> {n.label}
                  </a>
                ))}
              </nav>
              <AccessButton
                signedIn={signedIn}
                dashboardHref={dashboardHref}
                onLogin={openLogin}
                className="staff"
                signedInChildren={dashLabel}
              >
                {staffLabel}
              </AccessButton>
              <button
                className="menu"
                type="button"
                aria-label="Menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <i className={`fa-solid ${menuOpen ? "fa-xmark" : "fa-bars"}`} />
              </button>
            </div>
            {menuOpen && (
              <nav className="mobile-nav" aria-label="Mobile navigation">
                {NAV.map((n) => (
                  <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)}>
                    <i className={`fa-solid ${n.icon}`} /> {n.label}
                  </a>
                ))}
              </nav>
            )}
          </header>

          <main>
            <section className="hero" id="home" aria-label="ORSMS African school image slider">
              <div className="slides">
                {SLIDES.map((src, i) => (
                  <div
                    key={src}
                    className={`slide${i === slide ? " active" : ""}`}
                    style={{ backgroundImage: `url('${src}')` }}
                    aria-hidden={i !== slide}
                  />
                ))}
              </div>
              <div className="container hero-content">
                <div className="hero-copy">
                  <h1>
                    Transforming Education
                    <br />
                    Through <span>Smart Technology</span>
                  </h1>
                  <p>
                    Empowering schools with digital solutions
                    <br />
                    for academic excellence.
                  </p>
                  <div className="hero-actions">
                    <a className="btn-primary" href="#features">
                      <i className="fa-solid fa-rocket" /> Explore Our System
                    </a>
                    <AccessButton
                      signedIn={signedIn}
                      dashboardHref={dashboardHref}
                      onLogin={openLogin}
                      className="btn-outline"
                      signedInChildren={dashLabel}
                    >
                      {staffLabel}
                    </AccessButton>
                  </div>
                </div>
              </div>
              <button className="arrow prev" type="button" aria-label="Previous slide" onClick={() => goSlide(slide - 1)}>
                <i className="fa-solid fa-chevron-left" />
              </button>
              <button className="arrow next" type="button" aria-label="Next slide" onClick={() => goSlide(slide + 1)}>
                <i className="fa-solid fa-chevron-right" />
              </button>
              <div className="dots">
                {SLIDES.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    className={`dot${i === slide ? " active" : ""}`}
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => goSlide(i)}
                  />
                ))}
              </div>
              <div className="slide-count">
                Slide {slide + 1} / {SLIDE_COUNT}
              </div>
            </section>

            <section
              className="quote"
              id="quote"
              onMouseEnter={() => setQuotePaused(true)}
              onMouseLeave={() => setQuotePaused(false)}
            >
              <div className="quote-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="quote-avatar" src="/welcome/orsms-slide-6.webp" alt="African educator" />
                <div className="quote-mark">“</div>
                <div className="quote-copy">
                  <div className="qviewport" aria-live="polite">
                    <div className="qtrack" style={{ transform: `translateX(-${quote * 100}%)` }}>
                      {QUOTES.map(([text, author], i) => (
                        <figure key={author} className="qslide" aria-hidden={i !== quote}>
                          <p>“{text}”</p>
                          <strong>— {author}</strong>
                        </figure>
                      ))}
                    </div>
                  </div>
                  <div className="qdots" role="tablist" aria-label="Choose quote">
                    {QUOTES.map(([, author], i) => (
                      <button
                        key={author}
                        type="button"
                        role="tab"
                        aria-selected={i === quote}
                        aria-label={`Quote ${i + 1}: ${author}`}
                        className={`qdot${i === quote ? " active" : ""}`}
                        onClick={() => goQuote(i)}
                      />
                    ))}
                  </div>
                </div>
                <div className="quote-arrows">
                  <span className="qcount">
                    {String(quote + 1).padStart(2, "0")}
                    <small> / {String(QUOTES.length).padStart(2, "0")}</small>
                  </span>
                  <button type="button" aria-label="Previous quote" onClick={() => goQuote(quote - 1)}>
                    <i className="fa-solid fa-chevron-left" />
                  </button>
                  <button type="button" aria-label="Next quote" onClick={() => goQuote(quote + 1)}>
                    <i className="fa-solid fa-chevron-right" />
                  </button>
                </div>
              </div>
              <div className="qprogress">
                <span
                  key={`${quote}-${quoteTimer}`}
                  style={{ animationDuration: `${QUOTE_MS}ms`, animationPlayState: quotePaused ? "paused" : "running" }}
                />
              </div>
            </section>

            <section className="features" id="features">
              <div className="container">
                <h2 className="section-title">Our Key Features</h2>
                <div className="feature-grid">
                  <article className="feature">
                    <i className="fa-solid fa-users" />
                    <b>Student<br />Management</b>
                  </article>
                  <article className="feature">
                    <i className="fa-solid fa-person-chalkboard" />
                    <b>Teacher<br />Management</b>
                  </article>
                  <article className="feature">
                    <i className="fa-solid fa-calendar-check" />
                    <b>Attendance &amp;<br />Timetable</b>
                  </article>
                  <article className="feature">
                    <i className="fa-solid fa-chart-column" />
                    <b>Results &amp;<br />Reports</b>
                  </article>
                  <article className="feature">
                    <i className="fa-solid fa-sack-dollar" />
                    <b>Fee Management</b>
                  </article>
                  <article className="feature">
                    <i className="fa-solid fa-comments" />
                    <b>School<br />Communication</b>
                  </article>
                  <article className="feature feature-bundle" aria-label="Lesson Plan, Subject Log and Teacher On Duty">
                    <div className="bundle-row"><i className="fa-solid fa-book-open" /><b>Lesson Plan</b></div>
                    <div className="bundle-row"><i className="fa-solid fa-clipboard-list" /><b>Subject Log</b></div>
                    <div className="bundle-row"><i className="fa-solid fa-user-clock" /><b>Teacher On Duty</b></div>
                  </article>
                </div>
              </div>
            </section>

            <section className="stats" id="stats">
              <div className="stats-inner">
                <div className="stat">
                  <i className="fa-solid fa-users" />
                  <div><strong>{stat(counts?.students)}</strong><span>Students Managed</span></div>
                </div>
                <div className="stat">
                  <i className="fa-solid fa-user" />
                  <div><strong>{stat(counts?.teachers)}</strong><span>Teachers</span></div>
                </div>
                <div className="stat">
                  <i className="fa-solid fa-book-open" />
                  <div><strong>{stat(counts?.subjects)}</strong><span>Subjects</span></div>
                </div>
                <div className="stat">
                  <i className="fa-solid fa-school" />
                  <div><strong>{stat(counts?.classes)}</strong><span>Classes</span></div>
                </div>
              </div>
            </section>

            <section className="cta">
              <div className="container cta-inner">
                <i className="fa-solid fa-trophy trophy" />
                <div className="cta-copy">
                  <h2>Ready to Transform Your School?</h2>
                  <p>Experience smarter school administration today.</p>
                </div>
                <div className="cta-actions">
                  <AccessButton
                    signedIn={signedIn}
                    dashboardHref={dashboardHref}
                    onLogin={openLogin}
                    className="btn-primary"
                    signedInChildren={<>Open Dashboard <i className="fa-solid fa-chevron-right" /></>}
                  >
                    Get Started <i className="fa-solid fa-chevron-right" />
                  </AccessButton>
                  <AccessButton
                    signedIn={signedIn}
                    dashboardHref={dashboardHref}
                    onLogin={openLogin}
                    className="btn-outline"
                    signedInChildren={dashLabel}
                  >
                    {staffLabel}
                  </AccessButton>
                </div>
              </div>
            </section>
          </main>

          <footer id="footer">
            <div className="footer-inner">
              <a className="footer-brand" href="#home">
                <BrandMark />
                <BrandText />
              </a>
              <div className="quick">
                <strong>Quick Links:</strong>
                <a href="#home">Home</a> | <a href="#quote">About</a> | <a href="#features">Features</a> |{" "}
                <a href="#footer">Contact</a>
              </div>
              <div className="social">
                <span>Connect With Us:</span>
                <a href="#" aria-label="Facebook"><i className="fa-brands fa-facebook-f" /></a>
                <a href="#" aria-label="YouTube"><i className="fa-brands fa-youtube" /></a>
                <a href="#" aria-label="WhatsApp"><i className="fa-brands fa-whatsapp" /></a>
                <a href="#" aria-label="Telegram"><i className="fa-brands fa-telegram" /></a>
              </div>
              <div className="motto">Excellence in Education</div>
            </div>
          </footer>
        </div>
      </div>

      {loginOpen && !signedIn && <StaffLoginModal onClose={closeLogin} />}
    </>
  );
}
