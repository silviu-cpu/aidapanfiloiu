"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useRef, useState, type RefObject } from "react";
import { CAMERA_FOV, CAMERA_START, Scene } from "./Scene";
import type { HeroStore } from "./utils";

/**
 * Calitatea scenei, aleasă după dispozitiv. Telefoanele au plăci video mult mai slabe
 * decât un laptop: acolo desenăm la rezoluție mai mică și cu umbre mai ieftine.
 */
function pickQuality() {
  const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
  const device = window.devicePixelRatio || 1;
  return {
    mobile,
    maxDpr: Math.min(device, mobile ? 1.5 : 1.75),
    minDpr: Math.min(device, mobile ? 1 : 1.25),
    shadowSize: mobile ? 1024 : 2048,
  };
}

/** După câte schimbări de direcție (scade → crește → scade) rezoluția rămâne fixă. */
const MAX_FLIPS = 2;

/** Canvas-ul 3D. Se încarcă doar în browser și se oprește când secțiunea nu e pe ecran. */
export default function HeroCanvas({
  store,
  active,
  onReady,
}: {
  store: RefObject<HeroStore>;
  active: boolean;
  onReady?: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [quality] = useState(pickQuality);
  const [dpr, setDpr] = useState(quality.maxDpr);
  // Cât timp rezoluția se mai poate ajusta. Fiecare schimbare redimensionează canvas-ul,
  // iar asta se vede ca o sacadare, deci o facem cât mai rar.
  const [tuning, setTuning] = useState(true);
  const lastDir = useRef(0);
  const flips = useRef(0);

  /*
   * Ajustarea rezoluției după cum ține dispozitivul ritmul.
   * - Pe telefon coboară o singură dată, direct la minim, și apoi rămâne așa: fără
   *   urcări și coborâri repetate în timpul scroll-ului.
   * - Pe desktop poate și urca la loc, dar se oprește după câteva schimbări de direcție.
   * Ajustările care n-ar schimba nimic (deja la maxim/minim) sunt ignorate, ca să nu
   * redimensionăm canvas-ul degeaba.
   */
  const adjust = (dir: 1 | -1) => {
    if (!tuning || (quality.mobile && dir > 0)) return;
    const next =
      dir > 0
        ? Math.min(quality.maxDpr, dpr + 0.25)
        : quality.mobile
          ? quality.minDpr
          : Math.max(quality.minDpr, dpr - 0.25);
    if (next === dpr) return;
    if (lastDir.current && lastDir.current !== dir) flips.current += 1;
    lastDir.current = dir;
    setDpr(next);
    if (quality.mobile || flips.current >= MAX_FLIPS) setTuning(false);
  };

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={dpr}
      // Canvas-ul nu folosește poziția lui pe pagină, deci nu ascultăm scroll-ul ca s-o măsurăm.
      resize={{ scroll: false }}
      shadows="percentage"
      camera={{ position: CAMERA_START.toArray(), fov: CAMERA_FOV, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        // Umbrele se recalculează doar când se mișcă ceva pe tavă (vezi Scene), nu la fiecare cadru.
        gl.shadowMap.autoUpdate = false;
        gl.shadowMap.needsUpdate = true;
        setReady(true);
      }}
      style={{ opacity: ready ? 1 : 0, transition: "opacity 1.2s ease" }}
    >
      {/*
        Dacă dispozitivul nu ține ritmul, rezoluția scade (vezi `adjust`).
        Atenție: `flipflops`/`onFallback` din drei numără și ajustările „merge bine”,
        deci pe un dispozitiv rapid coborau rezoluția la minim după ~10 secunde.
        De aceea numărăm noi schimbările, în `adjust`.
      */}
      {tuning && (
        <PerformanceMonitor
          bounds={(refresh) => (refresh > 90 ? [50, 80] : [45, 57])}
          onDecline={() => adjust(-1)}
          onIncline={() => adjust(1)}
        />
      )}
      <Suspense fallback={null}>
        <Scene store={store} shadowSize={quality.shadowSize} />
        <AfterFirstFrames onDone={onReady} />
      </Suspense>
    </Canvas>
  );
}

/**
 * Anunță că scena e gata abia după primele cadre desenate: atunci s-au compilat
 * materialele și umbrele, deci intrarea pensei nu mai sacadează.
 */
function AfterFirstFrames({ onDone }: { onDone?: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 3) onDone?.();
  });
  return null;
}
