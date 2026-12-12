"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type BenefitIconVariant = "mentoring" | "network" | "growth";

interface Benefit3DIconProps {
  variant: BenefitIconVariant;
  className?: string;
}

/**
 * Lightweight Three.js procedural 3D emblem for each HIPMI benefit pillar.
 * Uses a single WebGL context with full resource disposal, IntersectionObserver
 * pause when offscreen, pointer parallax, and prefers-reduced-motion support.
 */
export const Benefit3DIcon: React.FC<Benefit3DIconProps> = ({
  variant,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 160;
    const height = container.clientHeight || 160;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglSupported(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 4.6);

    // Studio lighting tuned for Burgundy & Antique Gold materials
    const ambientLight = new THREE.AmbientLight(0xfff5ec, 1.1);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff0dd, 2.4);
    keyLight.position.set(3, 4, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe8b577, 1.8);
    rimLight.position.set(-4, -2, 3);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x8c2335, 1.4, 12);
    fillLight.position.set(0, -2.5, 2.5);
    scene.add(fillLight);

    // Shared brand PBR materials
    const burgundyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#5A1722"),
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.75,
      clearcoatRoughness: 0.2,
    });

    const goldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#E8B577"),
      roughness: 0.24,
      metalness: 0.85,
    });

    const copperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#AF7D66"),
      roughness: 0.32,
      metalness: 0.72,
    });

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const geometries: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };

    if (variant === "mentoring") {
      // Sculpted 3D Academic Mortarboard + Gold Tassel
      const capGroup = new THREE.Group();

      // Diamond mortarboard top
      const boardGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.1, 1.65));
      const boardMesh = new THREE.Mesh(boardGeo, burgundyMat);
      boardMesh.rotation.y = Math.PI / 4;
      boardMesh.position.y = 0.34;
      capGroup.add(boardMesh);

      // Gold trim rim under board
      const rimGeo = trackGeo(new THREE.BoxGeometry(1.7, 0.03, 1.7));
      const rimMesh = new THREE.Mesh(rimGeo, goldMat);
      rimMesh.rotation.y = Math.PI / 4;
      rimMesh.position.y = 0.28;
      capGroup.add(rimMesh);

      // Crown / skullcap base
      const crownGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.72, 0.56, 32));
      const crownMesh = new THREE.Mesh(crownGeo, burgundyMat);
      crownMesh.position.y = -0.02;
      capGroup.add(crownMesh);

      // Gold center button
      const btnGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 24));
      const btnMesh = new THREE.Mesh(btnGeo, goldMat);
      btnMesh.position.y = 0.41;
      capGroup.add(btnMesh);

      // Tassel cord & drop
      const cordGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 12));
      const cordMesh = new THREE.Mesh(cordGeo, goldMat);
      cordMesh.rotation.z = Math.PI / 2;
      cordMesh.rotation.y = -Math.PI / 6;
      cordMesh.position.set(0.4, 0.4, 0.24);
      capGroup.add(cordMesh);

      const dropGeo = trackGeo(new THREE.ConeGeometry(0.1, 0.42, 16));
      const dropMesh = new THREE.Mesh(dropGeo, goldMat);
      dropMesh.position.set(0.84, 0.12, 0.48);
      capGroup.add(dropMesh);

      capGroup.rotation.x = 0.22;
      rootGroup.add(capGroup);
    } else if (variant === "network") {
      // Sculpted 3D Orbital Network Globe
      const netGroup = new THREE.Group();

      // Faceted burgundy core
      const coreGeo = trackGeo(new THREE.IcosahedronGeometry(0.58, 1));
      const coreMesh = new THREE.Mesh(coreGeo, burgundyMat);
      netGroup.add(coreMesh);

      // Wireframe gold cage around core
      const cageGeo = trackGeo(new THREE.IcosahedronGeometry(0.62, 1));
      const cageMat = new THREE.MeshBasicMaterial({
        color: 0xe8b577,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      });
      const cageMesh = new THREE.Mesh(cageGeo, cageMat);
      netGroup.add(cageMesh);

      // Two tilted orbital rings
      const ring1Geo = trackGeo(new THREE.TorusGeometry(1.02, 0.028, 16, 64));
      const ring1 = new THREE.Mesh(ring1Geo, goldMat);
      ring1.rotation.set(Math.PI / 3, 0.3, 0);
      netGroup.add(ring1);

      const ring2Geo = trackGeo(new THREE.TorusGeometry(1.16, 0.022, 16, 64));
      const ring2 = new THREE.Mesh(ring2Geo, copperMat);
      ring2.rotation.set(-Math.PI / 3.2, -0.45, 0.2);
      netGroup.add(ring2);

      // Orbiting satellite nodes
      const nodeGeo = trackGeo(new THREE.SphereGeometry(0.11, 20, 20));
      const nodePositions: [number, number, number][] = [
        [1.02, 0.15, 0.25],
        [-0.95, -0.35, 0.3],
        [0.25, 0.92, -0.45],
        [-0.3, -0.88, -0.5],
        [0.68, -0.52, 0.72],
      ];
      nodePositions.forEach(([x, y, z], idx) => {
        const node = new THREE.Mesh(nodeGeo, idx % 2 === 0 ? goldMat : copperMat);
        node.position.set(x, y, z);
        netGroup.add(node);
      });

      rootGroup.add(netGroup);
    } else {
      // Sculpted 3D Ascending Growth Bars + Gold Arrow
      const growthGroup = new THREE.Group();

      const barSpecs = [
        { x: -0.62, h: 0.58, mat: copperMat },
        { x: -0.08, h: 0.98, mat: burgundyMat },
        { x: 0.46, h: 1.42, mat: burgundyMat },
      ];

      barSpecs.forEach(({ x, h, mat }) => {
        const bGeo = trackGeo(new THREE.BoxGeometry(0.36, h, 0.36));
        const bMesh = new THREE.Mesh(bGeo, mat);
        bMesh.position.set(x, -0.75 + h / 2, 0);
        growthGroup.add(bMesh);

        // Gold cap on each bar
        const capGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.06, 0.38));
        const capMesh = new THREE.Mesh(capGeo, goldMat);
        capMesh.position.set(x, -0.75 + h + 0.03, 0);
        growthGroup.add(capMesh);
      });

      // Diagonal ascending gold shaft + arrowhead
      const arrowGroup = new THREE.Group();
      const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 1.45, 16));
      const shaftMesh = new THREE.Mesh(shaftGeo, goldMat);
      arrowGroup.add(shaftMesh);

      const headGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.38, 20));
      const headMesh = new THREE.Mesh(headGeo, goldMat);
      headMesh.position.y = 0.82;
      arrowGroup.add(headMesh);

      arrowGroup.rotation.z = -Math.PI / 4.2;
      arrowGroup.position.set(0.05, 0.38, 0.34);
      growthGroup.add(arrowGroup);

      growthGroup.rotation.y = -0.25;
      rootGroup.add(growthGroup);
    }

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let isVisible = true;
    let rafId = 0;
    const clock = new THREE.Clock();

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );
    observer.observe(container);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 160;
      const h = container.clientHeight || 160;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible || document.hidden) return;

      const elapsed = clock.getElapsedTime();
      if (reducedMotionQuery.matches) {
        rootGroup.rotation.y = 0.25;
        rootGroup.position.y = 0;
      } else {
        rootGroup.rotation.y = elapsed * 0.55 + pointerRef.current.x * 0.45;
        rootGroup.rotation.x =
          Math.sin(elapsed * 0.8) * 0.08 + pointerRef.current.y * 0.25;
        rootGroup.position.y = Math.sin(elapsed * 1.4) * 0.07;
      }

      renderer.render(scene, camera);
    };

    // Render initial frame immediately even if reduced motion is on
    renderer.render(scene, camera);
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
      geometries.forEach((g) => g.dispose());
      burgundyMat.dispose();
      goldMat.dispose();
      copperMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  if (!webglSupported) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-hidden="true"
      className={`select-none touch-none ${className}`}
    />
  );
};
