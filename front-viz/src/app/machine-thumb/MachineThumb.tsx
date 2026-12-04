"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { useSearchParams } from "next/navigation";
import * as THREE from "three";
import { StationMachines } from "@/components/factory3d/machines";

/** Cadre la caméra sur l'équipement affiché (boîte englobante), vue 3/4 comme le synoptique. */
function Framed({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const done = useRef(false);
  // Dans la boucle de rendu (caméra fournie par R3F), une fois la géométrie montée.
  useFrame(({ camera, size }) => {
    if (done.current || !group.current) return;
    const box = new THREE.Box3().setFromObject(group.current);
    if (box.isEmpty()) return;
    const cam = camera as THREE.PerspectiveCamera;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const fov = THREE.MathUtils.degToRad(cam.fov);
    const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * (size.width / size.height)));
    const dist = (sphere.radius * 1.05) / Math.sin(fit / 2);
    const dir = new THREE.Vector3(0.62, 0.48, 0.62).normalize();
    cam.position.copy(sphere.center).addScaledVector(dir, dist);
    cam.near = dist / 50;
    cam.far = dist * 10;
    cam.lookAt(sphere.center);
    cam.updateProjectionMatrix();
    done.current = true;
  });
  return <group ref={group}>{children}</group>;
}

/** Un équipement seul, mêmes modèles et matériaux que le synoptique 3D. */
export default function MachineThumb() {
  const q = useSearchParams();
  const station = q.get("station") ?? "stamp";
  const machine = q.get("machine") ?? "press";
  return (
    // Taille fixe en haut à gauche : la capture est recadrée sur cette zone (scripts/machine_thumbs.py).
    <div style={{ position: "fixed", left: 0, top: 0, width: 480, height: 360, background: "transparent" }}>
      {/* badge du mode développement de Next : hors de la capture */}
      {/* fond transparent (les vignettes servent en thème clair et sombre) */}
      <style>{"nextjs-portal{display:none!important}html,body{background:transparent!important;background-image:none!important}"}</style>
      <Canvas dpr={2} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }} camera={{ fov: 30 }}>
        <hemisphereLight args={["#ffffff", "#aab3bf", 1.1]} />
        <directionalLight position={[8, 14, 10]} intensity={1.6} />
        <directionalLight position={[-10, 6, -6]} intensity={0.45} />
        <Framed>
          <StationMachines
            stationId={station}
            activity={0}
            andon="gray"
            statuses={{}}
            alarmed={null}
            selected={null}
            onSelect={() => {}}
            onHover={() => {}}
            only={machine}
          />
        </Framed>
      </Canvas>
    </div>
  );
}
