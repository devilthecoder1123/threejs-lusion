import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { loadPackedBufMesh } from "../utils/loadPackedBufMesh";

function makeCircleTexture() {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.9)");
  g.addColorStop(0.65, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function guessColorAttribute(geometry) {
  // Some .buf meshes have "Cd" (often Houdini "color"). Here it is 1 component; map to grayscale.
  const cd = geometry.getAttribute("Cd");
  if (!cd) return null;
  const out = new Float32Array(cd.count * 3);
  for (let i = 0; i < cd.count; i++) {
    const v = cd.array[i];
    out[i * 3 + 0] = v;
    out[i * 3 + 1] = v;
    out[i * 3 + 2] = v;
  }
  return new THREE.BufferAttribute(out, 3);
}

function setNShadeAsColor(geometry) {
  // Points buffers often provide nShade as Uint8Array vec4 (RGBA-ish).
  // Convert to normalized float RGB for vertexColors.
  const ns = geometry.getAttribute("nShade");
  if (!ns) return;
  const out = new Float32Array(ns.count * 3);
  for (let i = 0; i < ns.count; i++) {
    out[i * 3 + 0] = ns.array[i * 4 + 0] / 255;
    out[i * 3 + 1] = ns.array[i * 4 + 1] / 255;
    out[i * 3 + 2] = ns.array[i * 4 + 2] / 255;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(out, 3));
}

export default function BufAsset({
  url = "/buf/line_reel.buf",
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  visible = true,
  opacity = 1,
  color = "#d8d8d8",
  pointSize = 0.006,
  blending = "additive",
}) {
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadPackedBufMesh(url).then(({ geometry, header }) => {
        if (cancelled) return;
        if (!geometry.getAttribute("color")) {
          setNShadeAsColor(geometry);
          const cd = guessColorAttribute(geometry);
          if (cd) geometry.setAttribute("color", cd);
        }
        setLoaded({ geometry, header });
      }).catch((e) => console.error(e));
    return () => {
      cancelled = true;
    };
  }, [url]);

  const meshMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: 0.8,
        metalness: 0.05,
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
      }),
    [color]
  );

  const threeBlending =
    blending === "normal" ? THREE.NormalBlending : THREE.AdditiveBlending;

  const circleMap = useMemo(() => makeCircleTexture(), []);

  const pointsMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: pointSize,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: threeBlending,
        map: circleMap,
        alphaTest: 0.05,
      }),
    [pointSize, threeBlending, circleMap]
  );

  if (!loaded) return null;
  const { geometry, header } = loaded;

  if (header.meshType === "Points") {
    pointsMaterial.vertexColors = Boolean(geometry.getAttribute("color"));
    pointsMaterial.opacity = opacity;
    return (
      <points
        visible={visible}
        geometry={geometry}
        material={pointsMaterial}
        position={position}
        rotation={rotation}
        scale={scale}
        frustumCulled={false}
      />
    );
  }

  meshMaterial.vertexColors = Boolean(geometry.getAttribute("color"));
  meshMaterial.opacity = opacity;
  return (
    <mesh
      visible={visible}
      geometry={geometry}
      material={meshMaterial}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

