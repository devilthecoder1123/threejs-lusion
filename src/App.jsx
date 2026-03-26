import "./App.css";
import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import LusionAboutScene from "./components/LusionAboutScene";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

function App() {
  const [heroStage, setHeroStage] = useState(0);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const st = ScrollTrigger.create({
      trigger: document.documentElement,
      start: "top top",
      end: "bottom bottom",
      scrub: 1,
      onUpdate: (self) => {
        const p = self.progress;
        // Hero-only: Stage 0 then lockup
        const next = p < 0.18 ? 0 : 1;
        setHeroStage((prev) => (prev === next ? prev : next));
      },
    });

    return () => st.kill();
  }, []);

  return (
    <>
      <main>
        {/* Intentionally no image overlays: the background is pure WebGL (.buf) */}
        <Canvas
          id='canvas-elem'
          style={{
            height: "100vh",
            width: "100vw",
            position: "fixed",
            top: 0,
            left: 0,
            zIndex: 1,
          }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false }}
          camera={{ position: [0, 1.15, 3.7], fov: 42, near: 0.01, far: 120 }}
        >
          <LusionAboutScene />
        </Canvas>
        <section id="section-1" data-hero-stage={heroStage}>
          <header className="topbar">
            <div className="brand">LUSION</div>
            <div className="topbar-actions">
              <button className="pill" type="button">
                LET&apos;S TALK
              </button>
              <button className="pill pill--menu" type="button">
                MENU
              </button>
            </div>
          </header>

          <div className="heroOverlay">
            <div className="heroStage heroStage--0" aria-hidden={heroStage !== 0}>
              <div className="heroBigMark">LUSION</div>
              <div className="heroScrollCue">
                <span className="mono">SCROLL TO EXPLORE</span>
              </div>
            </div>

            <div className="heroStage heroStage--1" aria-hidden={heroStage !== 1}>
              <div className="heroLeftLockup">
                <div className="heroEyebrow mono">WE ARE</div>
                <div className="heroH1">LUSION</div>
                <div className="heroH1">A CREATIVE</div>
                <div className="heroH1">PRODUCTION STUDIO</div>
              </div>
              <div className="heroRightLockup">
                <div className="heroH2">NICE TO</div>
                <div className="heroH2">MEET YOU</div>
              </div>
            </div>

          </div>

          <div className="plusRow" aria-hidden="true">
            {Array.from({ length: 7 }).map((_, i) => (
              <span key={i} className="plus">
                +
              </span>
            ))}
          </div>

          <div className="scrollRail" aria-hidden="true">
            <span className="scrollThumb" />
          </div>
        </section>
        {/* Spacer to allow scroll-driven camera */}
        <section style={{ minHeight: "150vh" }} aria-hidden="true" />
      </main>
    </>
  )
}

export default App
