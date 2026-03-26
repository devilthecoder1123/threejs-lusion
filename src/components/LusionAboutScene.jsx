import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import BufAsset from "./BufMesh";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function softstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function LightBeam({ position = [0, 1.1, -0.2], materialRef }) {
  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0.55 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uOpacity;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        void main() {
          // radial-ish falloff + vertical fade
          float r = abs(vUv.x - 0.5) * 2.0;
          float core = pow(1.0 - r, 2.5);
          float v = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
          float grain = mix(0.85, 1.15, hash(vUv * 600.0));
          float a = core * v * uOpacity * grain;
          gl_FragColor = vec4(vec3(0.75, 0.85, 1.0) * a, a);
        }
      `,
    });
  }, []);

  useEffect(() => {
    if (!materialRef) return;
    materialRef.current = mat;
    return () => {
      if (materialRef.current === mat) materialRef.current = null;
    };
  }, [mat, materialRef]);

  return (
    <mesh position={position} rotation={[-0.35, 0.0, 0.08]}>
      <coneGeometry args={[0.9, 2.6, 48, 1, true]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
}

function FloatingDust() {
  const points = useRef();
  const { viewport } = useThree();

  const geo = useMemo(() => {
    const count = 1400;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * viewport.width * 1.2;
      const y = Math.random() * viewport.height * 1.2;
      const z = (Math.random() - 0.5) * 1.8;
      pos[i * 3 + 0] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [viewport.height, viewport.width]);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.015,
        sizeAttenuation: true,
        color: new THREE.Color("#cfe1ff"),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );

  useFrame((state) => {
    if (!points.current) return;
    points.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.08;
    points.current.rotation.x = Math.cos(state.clock.elapsedTime * 0.08) * 0.05;
  });

  return <points ref={points} geometry={geo} material={mat} frustumCulled={false} />;
}

export default function LusionAboutScene({ hovered }) {
  const rig = useRef();
  const { camera, scene } = useThree();
  const spot = useRef();
  const beamMat = useRef();
  const scroll = useRef({ t: 0 });

  // Atmosphere
  useMemo(() => {
    scene.fog = new THREE.FogExp2("#070a12", 0.55);
    scene.background = new THREE.Color("#050712");
    return null;
  }, [scene]);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    // Drive scroll.t from 0..1 across the whole page.
    const st = ScrollTrigger.create({
      trigger: document.documentElement,
      start: "top top",
      end: "bottom bottom",
      scrub: 1,
      onUpdate: (self) => {
        scroll.current.t = self.progress;
      },
    });

    return () => {
      st.kill();
    };
  }, []);

  const cam = useMemo(() => {
    // Keyframes tuned to feel like Lusion’s slow push-in + slight pan.
    return {
      p0: new THREE.Vector3(0.0, 0.62, 1.55),
      p1: new THREE.Vector3(-0.08, 0.58, 1.25),
      p2: new THREE.Vector3(0.12, 0.54, 1.05),
      p3: new THREE.Vector3(0.0, 0.5, 0.9),
      l0: new THREE.Vector3(0.0, 0.18, 0.0),
      l1: new THREE.Vector3(0.0, 0.14, 0.0),
      l2: new THREE.Vector3(0.0, 0.12, 0.0),
    };
  }, []);

  useFrame((state) => {
    const t = clamp01(scroll.current.t);

    // Segment-based interpolation (0..1 broken into 3 phases)
    const seg = t < 0.45 ? 0 : t < 0.8 ? 1 : 2;
    const u =
      seg === 0 ? t / 0.45 : seg === 1 ? (t - 0.45) / 0.35 : (t - 0.8) / 0.2;
    const ease = u * u * (3 - 2 * u);

    const pos =
      seg === 0
        ? cam.p0.clone().lerp(cam.p1, ease)
        : seg === 1
        ? cam.p1.clone().lerp(cam.p2, ease)
        : cam.p2.clone().lerp(cam.p3, ease);

    const look =
      seg === 0
        ? cam.l0.clone().lerp(cam.l1, ease)
        : cam.l1.clone().lerp(cam.l2, ease);

    // Micro drift layered on top
    pos.x += Math.sin(state.clock.elapsedTime * 0.12) * 0.04;
    pos.y += Math.cos(state.clock.elapsedTime * 0.09) * 0.02;
    pos.z += Math.sin(state.clock.elapsedTime * 0.07) * 0.02;

    camera.position.copy(pos);
    camera.lookAt(look);

    // Fog density subtly ramps with scroll to add cinematic depth
    if (scene.fog) {
      scene.fog.density = 0.48 + t * 0.22;
    }

    if (rig.current) {
      rig.current.rotation.y =
        Math.sin(state.clock.elapsedTime * 0.08) * 0.05 + (t - 0.5) * 0.12;
      rig.current.rotation.x = (t - 0.5) * -0.05;
      rig.current.position.y = Math.sin(state.clock.elapsedTime * 0.2) * 0.01;
    }

    // Light “breathes” with scroll: stronger near the middle, dimmer at ends
    const beam = 0.35 + 0.65 * (1 - Math.abs(t - 0.5) * 2);
    if (spot.current) spot.current.intensity = 8 + 10 * beam;
    if (beamMat.current) beamMat.current.uniforms.uOpacity.value = 0.35 + 0.35 * beam;
  });

  // hover → choose which “hero” asset should be strongest
  const lineTarget =
    !hovered || hovered === "tomorrowland"
      ? "reel"
      : hovered === "navy-pier"
      ? "office"
      : hovered === "msi-chicago"
      ? "capability"
      : null;

  const peopleTarget =
    hovered === "phone"
      ? "andrii"
      : hovered === "kikk"
      ? "luana"
      : hovered === "kennedy"
      ? "sunny"
      : hovered === "opera"
      ? "paul"
      : null;

  // Soft fade weights (simple but effective)
  const baseLine = lineTarget ? 1 : 0;
  const basePeople = peopleTarget ? 1 : 0;
  const lineFade = softstep(0, 1, baseLine);
  const peopleFade = softstep(0, 1, basePeople);

  return (
    <group ref={rig}>
      <ambientLight intensity={0.05} />
      <spotLight
        ref={spot}
        position={[-0.45, 1.7, 0.5]}
        intensity={12}
        angle={0.6}
        penumbra={0.9}
        color={"#d7e6ff"}
        distance={6}
      />
      <directionalLight position={[1.8, 2.4, 1.6]} intensity={0.4} color={"#9fb8ff"} />

      <LightBeam materialRef={beamMat} />
      <FloatingDust />

      {/* Terrain */}
      <BufAsset url="/buf/terrain.buf" position={[0, -0.62, 0]} scale={1.55} opacity={1} />
      <BufAsset
        url="/buf/terrain_lines.buf"
        position={[0, -0.62, 0]}
        scale={1.55}
        opacity={0.35}
        pointSize={0.008}
      />

      {/* Rocks (static meshes, add depth like in screenshot) */}
      <group position={[0, -0.62, 0]} scale={1.55}>
        <BufAsset url="/buf/rock_1.buf" position={[-0.75, 0.2, -0.35]} rotation={[0.1, 0.5, 0]} scale={0.25} opacity={0.9} />
        <BufAsset url="/buf/rock_2.buf" position={[0.65, 0.18, -0.2]} rotation={[0.0, -0.6, 0.05]} scale={0.22} opacity={0.9} />
        <BufAsset url="/buf/rock_3.buf" position={[0.25, 0.12, 0.25]} rotation={[0.0, 0.2, -0.08]} scale={0.18} opacity={0.85} />
      </group>

      {/* Line hero (fade instead of hard swap) */}
      <BufAsset
        url="/buf/line_reel.buf"
        position={[0.0, 0.02, 0.0]}
        scale={0.72}
        opacity={!lineTarget || lineTarget === "reel" ? 0.95 : 0.0}
        visible={true}
        blending="normal"
      />
      <BufAsset
        url="/buf/line_office.buf"
        position={[0.0, 0.02, 0.0]}
        scale={0.72}
        opacity={lineTarget === "office" ? 0.95 : 0.0}
        visible={true}
        blending="normal"
      />
      <BufAsset
        url="/buf/line_capability.buf"
        position={[0.0, 0.02, 0.0]}
        scale={0.72}
        opacity={lineTarget === "capability" ? 0.95 : 0.0}
        visible={true}
        blending="normal"
      />

      {/* People pointclouds (fade in) */}
      <BufAsset
        url="/buf/andrii.buf"
        position={[0.0, 0.05, 0.0]}
        scale={1.0}
        opacity={peopleTarget === "andrii" ? 1.0 : 0.0}
        pointSize={0.01}
      />
      <BufAsset
        url="/buf/luana.buf"
        position={[0.0, 0.05, 0.0]}
        scale={1.0}
        opacity={peopleTarget === "luana" ? 1.0 : 0.0}
        pointSize={0.01}
      />
      <BufAsset
        url="/buf/sunny.buf"
        position={[0.0, 0.05, 0.0]}
        scale={1.0}
        opacity={peopleTarget === "sunny" ? 1.0 : 0.0}
        pointSize={0.01}
      />
      <BufAsset
        url="/buf/paul.buf"
        position={[0.0, 0.05, 0.0]}
        scale={1.0}
        opacity={peopleTarget === "paul" ? 1.0 : 0.0}
        pointSize={0.01}
      />

      {/* Default “idle” motion points (subtle life even when not hovering) */}
      <BufAsset
        url="/buf/person_idle.buf"
        position={[0.0, -0.03, 0.0]}
        scale={1.0}
        opacity={hovered ? 0.15 : 0.35}
        pointSize={0.008}
      />

      {/* Animated rock points shimmer */}
      <BufAsset url="/buf/rock_animation_1.buf" position={[-0.3, 0.05, 0.1]} scale={1.0} opacity={0.22 + 0.25 * lineFade} pointSize={0.008} />
      <BufAsset url="/buf/rock_animation_2.buf" position={[0.25, 0.02, -0.05]} scale={1.0} opacity={0.18 + 0.2 * peopleFade} pointSize={0.008} />
      <BufAsset url="/buf/rock_animation_3.buf" position={[0.1, 0.07, 0.22]} scale={1.0} opacity={0.18} pointSize={0.008} />
    </group>
  );
}

