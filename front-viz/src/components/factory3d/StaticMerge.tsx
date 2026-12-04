"use client";

// Fusion du décor statique : au montage, toutes les géométries enveloppées sont regroupées par
// matériau en quelques maillages (positions conservées). Des centaines d'objets de décor deviennent
// une vingtaine d'appels de dessin, ombres comprises. À réserver à ce qui ne bouge jamais et n'a
// pas de gestionnaire d'événement.

import { ReactNode, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function StaticMerge({ children }: { children: ReactNode }) {
  const source = useRef<THREE.Group>(null);
  const target = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    const src = source.current;
    const dst = target.current;
    if (!src || !dst) return;
    src.updateWorldMatrix(true, true);
    const toLocal = new THREE.Matrix4().copy(src.matrixWorld).invert();

    // Regroupement par matériau, et par drapeau d'ombre (les marquages au sol ne projettent pas).
    const buckets = new Map<string, { material: THREE.Material; noCast: boolean; geometries: THREE.BufferGeometry[] }>();
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const noCast = !!mesh.userData.noCast;
      const key = `${mesh.material.uuid}-${noCast}`;
      // Non indexée pour toutes : mergeGeometries exige un format homogène.
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld));
      // Attributs communs à toutes les primitives utilisées (position, normale, uv).
      for (const name of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(name)) geo.deleteAttribute(name);
      const bucket = buckets.get(key) ?? { material: mesh.material, noCast, geometries: [] };
      bucket.geometries.push(geo);
      buckets.set(key, bucket);
    });

    const created: THREE.Mesh[] = [];
    for (const { material, noCast, geometries } of buckets.values()) {
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.userData.noCast = noCast;
      mesh.castShadow = !noCast;
      mesh.receiveShadow = true;
      dst.add(mesh);
      created.push(mesh);
    }
    // Les originaux restent montés (React les gère) mais ne sont plus dessinés.
    src.visible = false;

    return () => {
      for (const m of created) {
        dst.remove(m);
        m.geometry.dispose();
      }
      src.visible = true;
    };
  }, []);

  return (
    <>
      <group ref={source}>{children}</group>
      <group ref={target} />
    </>
  );
}
