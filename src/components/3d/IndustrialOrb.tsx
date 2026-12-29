import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useTheme } from '../../context/ThemeContext';

interface IndustrialOrbProps {
  className?: string;
}

export const IndustrialOrb: React.FC<IndustrialOrbProps> = ({ className = 'w-full h-48 md:h-64' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const [hasWebGL, setHasWebGL] = useState(true);

  useEffect(() => {
    if (!containerRef.current) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let animId: number;

    try {
      const container = containerRef.current;
      const width = container.clientWidth || 300;
      const height = container.clientHeight || 200;

      // Scene, Camera, Renderer
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
      camera.position.z = 5;

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      container.replaceChildren(renderer.domElement);

      // Colors based on theme
      const primaryHex =
        theme === 'graphite-emerald'
          ? 0x10b981
          : theme === 'arctic-light'
          ? 0x3b82f6
          : theme === 'royal-violet'
          ? 0x8b5cf6
          : theme === 'ocean-teal'
          ? 0x0d9488
          : 0x6366f1; // midnight-indigo

      const secondaryHex =
        theme === 'graphite-emerald'
          ? 0x34d399
          : theme === 'arctic-light'
          ? 0x0ea5e9
          : theme === 'royal-violet'
          ? 0xc084fc
          : theme === 'ocean-teal'
          ? 0x2dd4bf
          : 0x06b6d4;

      // 1. Outer Wireframe Icosahedron (Geometric cage)
      const outerGeo = new THREE.IcosahedronGeometry(1.8, 1);
      const outerMat = new THREE.MeshBasicMaterial({
        color: primaryHex,
        wireframe: true,
        transparent: true,
        opacity: 0.4,
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      scene.add(outerMesh);

      // 2. Inner Glowing Core
      const innerGeo = new THREE.OctahedronGeometry(0.9, 2);
      const innerMat = new THREE.MeshBasicMaterial({
        color: secondaryHex,
        wireframe: true,
        transparent: true,
        opacity: 0.8,
      });
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      scene.add(innerMesh);

      // 3. Orbital Ring
      const ringGeo = new THREE.TorusGeometry(2.3, 0.02, 16, 100);
      const ringMat = new THREE.MeshBasicMaterial({
        color: secondaryHex,
        transparent: true,
        opacity: 0.45,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 3;
      scene.add(ringMesh);

      // 4. Floating Particles
      const particleCount = 50;
      const particleGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 6;
        positions[i + 1] = (Math.random() - 0.5) * 4;
        positions[i + 2] = (Math.random() - 0.5) * 4;
      }
      particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const particleMat = new THREE.PointsMaterial({
        color: primaryHex,
        size: 0.045,
        transparent: true,
        opacity: 0.7,
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      scene.add(particles);

      // Mouse Parallax & Continuous Motion
      let mouseX = 0;
      let mouseY = 0;
      let targetX = 0;
      let targetY = 0;
      let clock = 0;

      const handleMouseMove = (e: MouseEvent) => {
        const rect = container.getBoundingClientRect();
        mouseX = ((e.clientX - rect.left) / width - 0.5) * 2;
        mouseY = -((e.clientY - rect.top) / height - 0.5) * 2;
      };

      window.addEventListener('mousemove', handleMouseMove);

      // Continuous Animation Loop
      const animate = () => {
        animId = requestAnimationFrame(animate);
        clock += 0.015;

        // Smooth continuous interpolation
        targetX += (mouseX - targetX) * 0.05;
        targetY += (mouseY - targetY) * 0.05;

        // Continuous silky multi-axis rotation
        outerMesh.rotation.x += 0.0035;
        outerMesh.rotation.y += 0.006;

        innerMesh.rotation.x -= 0.005;
        innerMesh.rotation.y -= 0.007;

        ringMesh.rotation.z += 0.003;
        ringMesh.rotation.y += 0.002;

        particles.rotation.y += 0.001;

        // Subtle continuous floating harmonic movement
        scene.position.y = Math.sin(clock) * 0.08;
        scene.rotation.y = targetX * 0.35 + Math.sin(clock * 0.5) * 0.1;
        scene.rotation.x = -targetY * 0.35 + Math.cos(clock * 0.5) * 0.08;

        renderer?.render(scene, camera);
      };

      animate();

      // Resize observer
      const handleResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || 300;
        const h = container.clientHeight || 200;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('resize', handleResize);
        if (renderer && renderer.domElement) {
          renderer.dispose();
          container.replaceChildren();
        }
      };
    } catch {
      setHasWebGL(false);
    }
  }, [theme]);

  if (!hasWebGL) {
    return (
      <div className={`flex items-center justify-center p-6 ${className}`}>
        <div className="relative w-32 h-32 rounded-full border border-primary/30 bg-primary/5 flex items-center justify-center">
          <div className="w-20 h-20 rounded-full border border-secondary/40 animate-pulse bg-secondary/10 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-primary/40" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden cursor-grab active:cursor-grabbing ${className}`}
      aria-label="Interactive 3D Engineering Structure"
    />
  );
};
