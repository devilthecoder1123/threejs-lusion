import * as THREE from "three";

const STORAGE_TYPE_TO_CTOR = {
  Int16Array: Int16Array,
  Uint16Array: Uint16Array,
  Uint8Array: Uint8Array,
  Float32Array: Float32Array,
};

function decodeJsonHeader(buffer) {
  // First 4 bytes are the JSON header byte length (little-endian).
  const dv = new DataView(buffer);
  const jsonByteLength = dv.getUint32(0, true);
  const jsonBytes = new Uint8Array(buffer, 4, jsonByteLength);
  const jsonText = new TextDecoder().decode(jsonBytes);
  return { header: JSON.parse(jsonText), byteOffset: 4 + jsonByteLength };
}

function unpackComponent(raw, packed, storageType) {
  // Lusion-style pack: each component has { from, delta } describing the float range.
  // Raw integers are stored either as unsigned normalized (Uint*) or signed normalized (Int16).
  const from = packed.from;
  const delta = packed.delta;

  if (storageType === "Int16Array") {
    // Map int16 [-32768..32767] -> [0..1]
    const t = (raw + 32768) / 65535;
    return from + t * delta;
  }

  if (storageType === "Uint16Array") {
    return from + (raw / 65535) * delta;
  }

  if (storageType === "Uint8Array") {
    return from + (raw / 255) * delta;
  }

  // Float32 or unknown: pass-through
  return raw;
}

function decodeAttribute(rawArray, attrDef) {
  const { componentSize, storageType, needsPack, packedComponents } = attrDef;
  const count = rawArray.length / componentSize;

  if (!needsPack) {
    return { array: rawArray, itemSize: componentSize, count };
  }

  const out = new Float32Array(rawArray.length);
  for (let i = 0; i < rawArray.length; i++) {
    const c = i % componentSize;
    out[i] = unpackComponent(rawArray[i], packedComponents[c], storageType);
  }
  return { array: out, itemSize: componentSize, count };
}

export async function loadPackedBufMesh(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buffer = await res.arrayBuffer();

  const { header, byteOffset: startOffset } = decodeJsonHeader(buffer);
  const { vertexCount, indexCount, attributes } = header;

  let offset = startOffset;
  const geometry = new THREE.BufferGeometry();
  let indices = null;
  let indicesStorageType = null;

  for (const attr of attributes) {
    const Ctor = STORAGE_TYPE_TO_CTOR[attr.storageType];
    if (!Ctor) throw new Error(`Unsupported storageType: ${attr.storageType}`);

    const elementCount =
      (attr.id === "indices" ? indexCount : vertexCount) * attr.componentSize;

    const bytes = elementCount * Ctor.BYTES_PER_ELEMENT;
    const raw = new Ctor(buffer.slice(offset, offset + bytes));
    offset += bytes;

    if (attr.id === "indices") {
      indices = raw;
      indicesStorageType = attr.storageType;
      continue;
    }

    const decoded = decodeAttribute(raw, attr);
    geometry.setAttribute(
      attr.id,
      new THREE.BufferAttribute(decoded.array, decoded.itemSize)
    );
  }

  if (indices) {
    // WebGL index buffers are Uint16/Uint32. Some Lusion buffers store tiny indices as Uint8.
    if (indicesStorageType === "Uint8Array") {
      const up = new Uint16Array(indices.length);
      up.set(indices);
      geometry.setIndex(new THREE.BufferAttribute(up, 1));
    } else {
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    }
  }

  // Make Three.js happy: alias common semantics if present.
  if (geometry.getAttribute("position") && !geometry.getAttribute("normal")) {
    geometry.computeVertexNormals();
  }

  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return { geometry, header };
}

