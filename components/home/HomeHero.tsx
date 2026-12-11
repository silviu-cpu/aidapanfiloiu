"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { AppointmentLink } from "@/components/site/AppointmentModal";
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Loader } from "./Loader";
import type { HeroStore } from "./scene/utils";

const HeroCanvas = dynamic(() => import("./scene/HeroCanvas"), { ssr: false });

/**
 * Verifică dacă browserul poate crea un context WebGL. Fără placă video (unele calculatoare
 * vechi, accelerarea hardware oprită, roboții de test precum PageSpeed/Lighthouse),
 * three.js aruncă o eroare la creare care, neprinsă, înlocuia toată pagina cu ecranul de eroare.
 */
let webglSupport: boolean | undefined;
function supportsWebGL() {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}
// Suportul nu se schimbă în timpul vizitei, deci nu e nimic de ascultat.
const subscribeNever = () => () => {};

/** Plasă de siguranță: dacă scena 3D tot cade, hero-ul rămâne, doar fără 3D. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type HeroCopy = {
  titleA: string;
  titleB: string;
  lead: string;
  ctaPrimary: string;
  ctaSecondary: string;
  doctorName: string;
  doctorNote: string;
  /** Fotografia doamnei doctor, afișată mic lângă nume. */
  doctorPhoto: string;
  /** Specialitățile, afișate sub descriere. */
  pills: [string, string, string];
  scroll: string;
  s2Eyebrow: string;
  s2Title: string;
  s2Text: string;
  loading: string;
};

export function HomeHero({
  copy,
  contactHref,
  conditionsHref,
}: {
  copy: HeroCopy;
  contactHref: string;
  conditionsHref: string;
}) {
  const trackRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneTwoRef = useRef<HTMLDivElement>(null);
  const heroTextRef = useRef<HTMLDivElement>(null);
  const store = useRef<HeroStore>({ progress: 0, pointerX: 0, pointerY: 0, reduced: false, revealedAt: 0, textBottom: 0, heroBandTop: 0, heroTextTop: 0 });
  const [reduced, setReduced] = useState(false);
  const [active, setActive] = useState(true);
  const [canvasReady, setCanvasReady] = useState(false);
  // Pe server presupunem că WebGL există (ca HTML-ul să fie același); în browser se verifică
  // imediat după hidratare. Fără WebGL, sau dacă scena cade, hero-ul trece pe varianta statică.
  const webglSupported = useSyncExternalStore(subscribeNever, supportsWebGL, () => true);
  const [sceneFailed, setSceneFailed] = useState(false);
  const webgl = webglSupported && !sceneFailed;
  // Varianta statică (fără scroll lung și fără scenă animată): mișcare redusă sau fără WebGL.
  const staticHero = reduced || !webgl;
  // Scena 3D se încarcă abia după ce s-a desenat loader-ul, ca desenul să nu sacadeze.
  const [drawn, setDrawn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Devine true după ce loader-ul a ieșit complet; abia atunci pornesc lucrurile grele.
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    const id = window.setTimeout(() => setEntered(true), 600);
    return () => window.clearTimeout(id);
  }, [loaded]);

  // Cât timp e loader-ul pe ecran (și cât iese), pagina nu se poate derula și pornește mereu de sus.
  useEffect(() => {
    if (entered) return;
    const html = document.documentElement;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = "";
    };
  }, [entered]);

  // După loader: textul din hero urcă rând cu rând.
  useEffect(() => {
    if (!loaded || reduced) return;
    const ctx = gsap.context(() => {
      // Textul nu se mai estompează (opacitate): în timpul unei apariții cu opacitate,
      // contrastul scade sub pragul WCAG și Lighthouse îl măsoară greșit. În locul ei, o mască
      // (clip-path) care se deschide de sus în jos; marginile negative lasă umbra butonului întreagă.
      gsap.fromTo(
        "[data-hero-s1] > div > :not([data-specialties])",
        { y: 28, clipPath: "inset(-20% -20% 120% -20%)" },
        {
          y: 0,
          clipPath: "inset(-20% -20% -40% -20%)",
          duration: 1,
          ease: "power3.out",
          stagger: 0.08,
          // Textul urcă după ce loader-ul s-a stins în mare parte.
          delay: 0.4,
          clearProps: "transform,clipPath",
        },
      );
      const specialties = gsap.timeline({ delay: 0.75 });
      trackRef.current?.querySelectorAll("[data-specialty]").forEach((specialty) => {
        // Literele urcă dintr-un rând cu overflow-hidden, deci nu e nevoie de opacitate.
        specialties.from(specialty.querySelectorAll("[data-letter]"), {
          yPercent: 110,
          duration: 0.45,
          stagger: 0.035,
          ease: "power3.out",
          clearProps: "transform",
        });
      });
    }, trackRef);
    return () => ctx.revert();
  }, [loaded, reduced]);

  // Scena 3D trebuie să știe unde se termină textul din scena 2, ca tava să înceapă sub el.
  useEffect(() => {
    const stage = stageRef.current;
    const text = sceneTwoRef.current;
    if (!stage || !text) return;
    const heroText = heroTextRef.current;
    const measure = () => {
      const height = stage.clientHeight;
      if (!height) return;
      store.current.textBottom = (text.offsetTop + text.offsetHeight) / height;
      // Pe telefon, pensa din hero stă între bara de navigare și titlu.
      const bar = document.querySelector("header nav")?.getBoundingClientRect();
      store.current.heroBandTop = bar ? bar.bottom / height : 0;
      store.current.heroTextTop = heroText ? heroText.offsetTop / height : 0;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(text);
    if (heroText) ro.observe(heroText);
    return () => ro.disconnect();
  }, [reduced, store]);

  // Respectăm setarea de sistem „mișcare redusă”.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      store.current.reduced = mq.matches;
      setReduced(mq.matches);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [store]);

  // Mouse-ul mișcă ușor pensa și camera.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      store.current.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      store.current.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [store]);

  // Scena 3D se oprește când secțiunea iese din ecran.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Scroll lin (Lenis) + cronologia legată de scroll (GSAP ScrollTrigger).
  // Pornesc după ieșirea loader-ului: măsurarea paginii nu mai încurcă tranziția.
  useEffect(() => {
    if (staticHero || !entered) return;
    const st = store.current;
    gsap.registerPlugin(ScrollTrigger);

    // Pe telefon, bara de adrese care apare și dispare nu trebuie să recalculeze animația.
    ScrollTrigger.config({ ignoreMobileResize: true });

    // Scroll-ul lin (Lenis) e doar pentru mouse. Pe ecrane tactile rămâne scroll-ul
    // nativ al telefonului, care e deja fluid și nu are nevoie de încă un strat peste el.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const lenis = touch ? null : new Lenis({ lerp: 0.085 });
    lenis?.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: trackRef.current,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          onUpdate: (self) => {
            st.progress = self.progress;
          },
        },
      });

      tl.to("[data-hero-hint]", { autoAlpha: 0, duration: 0.04 }, 0)
        .to("[data-hero-s1]", { autoAlpha: 0, y: -70, duration: 0.14 }, 0.03);
      tl.fromTo("[data-hero-s2]", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.8)
        // Ține cronologia exact pe 0..1, ca să se potrivească cu scena 3D.
        .to({}, { duration: 0 }, 1);
    }, trackRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis?.destroy();
      st.progress = 0;
    };
  }, [staticHero, entered, store]);

  return (
    <>
      <Loader
        // Fără 3D, loader-ul nu mai are ce aștepta.
        ready={canvasReady || !webgl}
        reduced={reduced}
        label={copy.loading}
        name="Dr. Aida Panfiloiu"
        note={copy.pills.join(" · ")}
        onDrawn={() => setDrawn(true)}
        onDone={() => {
          // Pensa începe să urce puțin după ce loader-ul pornește spre ieșire.
          store.current.revealedAt = performance.now() + 200;
          setLoaded(true);
        }}
      />

      <section
        ref={trackRef}
        aria-labelledby="hero-title"
        className={staticHero ? "relative" : "relative h-[340svh] bg-[#1d4246]"}
      >
        <div ref={stageRef} className="hero-bg sticky top-0 h-svh overflow-hidden text-white">
          <div className="absolute inset-0" aria-hidden="true">
            {drawn && webgl && (
              <SceneBoundary
                onError={() => setSceneFailed(true)}
              >
                <HeroCanvas store={store} active={active} onReady={() => setCanvasReady(true)} />
              </SceneBoundary>
            )}
          </div>

          {/* Scena 1: textul din hero */}
          <div
            data-hero-s1
            className="pointer-events-none relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-5 pb-12 sm:px-8 sm:pb-20 md:justify-center md:pb-0"
          >
            <div ref={heroTextRef} className="pointer-events-auto max-w-2xl">
              <h1 id="hero-title" className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.5rem]">
                {copy.titleA}
                <span className="block font-semibold text-[#a9dcd9]">{copy.titleB}</span>
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed text-white/75 sm:mt-5">{copy.lead}</p>

              {/* Specialitățile se dezvăluie pe rând, literă cu literă. */}
              <ul data-specialties className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-white/85">
                {copy.pills.map((label, i) => (
                  <li key={label} className="flex items-center gap-5">
                    {i > 0 && <span aria-hidden="true" className="hidden h-4 w-px bg-white/20 sm:block" />}
                    <Link
                      data-specialty
                      href={conditionsHref}
                      aria-label={label}
                      className="inline-block whitespace-nowrap transition-colors hover:text-white"
                    >
                      <span aria-hidden="true" className="inline-block overflow-hidden align-bottom">
                        {Array.from(label).map((letter, index) => (
                          <span key={index} data-letter className="inline-block whitespace-pre">
                            {letter}
                          </span>
                        ))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
                <AppointmentLink
                  href={contactHref}
                  className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-ink shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5"
                >
                  {copy.ctaPrimary}
                </AppointmentLink>
                <Link
                  href={conditionsHref}
                  className="rounded-full border border-white/20 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20 md:backdrop-blur-md"
                >
                  {copy.ctaSecondary} <span aria-hidden="true">↗</span>
                </Link>
              </div>

              {/* Semnătura: fotografia reală, numele și experiența, fără cutie */}
              <div className="mt-10 hidden max-w-md items-center gap-5 border-t border-white/10 pt-6 sm:flex">
                {/* Cerc cu un inel fin mentă; poza e mărită pe față, ca un portret. */}
                <span className="shrink-0 rounded-full border border-[#8fe6ea]/40 p-1 shadow-lg shadow-black/25">
                  <span className="relative block size-20 overflow-hidden rounded-full bg-white">
                    <Image
                      src={copy.doctorPhoto}
                      alt=""
                      width={160}
                      height={160}
                      className="size-full origin-[50%_18%] scale-[1.55] object-cover object-[50%_12%]"
                    />
                  </span>
                </span>
                <span>
                  <span className="block font-serif text-2xl leading-tight text-white">{copy.doctorName}</span>
                  <span className="mt-1 block text-sm text-white/60">{copy.doctorNote}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Scena 2: textul de deasupra tăvii */}
          {!staticHero && (
            <div
              ref={sceneTwoRef}
              data-hero-s2
              className="invisible absolute inset-x-0 top-0 z-10 px-5 pt-28 text-center opacity-0 sm:pt-32 [@media(max-height:760px)]:pt-24"
            >
              <SceneTwoText copy={copy} />
            </div>
          )}

          {!staticHero && (
            <div data-hero-hint className="absolute inset-x-0 bottom-6 z-10 hidden flex-col md:flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/55">
              {copy.scroll}
              <span className="hero-hint-line h-8 w-px bg-white/40" />
            </div>
          )}
        </div>
      </section>

      {/* Cu mișcare redusă sau fără 3D, scena 2 devine o secțiune obișnuită */}
      {staticHero && (
        <section className="hero-bg px-5 py-24 text-center text-white">
          <SceneTwoText copy={copy} />
        </section>
      )}
    </>
  );
}

function SceneTwoText({ copy }: { copy: HeroCopy }) {
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8fe6ea]">{copy.s2Eyebrow}</p>
      <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl lg:text-5xl [@media(max-height:760px)]:text-3xl">{copy.s2Title}</h2>
      <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/70 sm:text-base [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:text-sm">{copy.s2Text}</p>
    </div>
  );
}
