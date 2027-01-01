import type { Vector3, Mesh } from 'three';
import { PALETTE } from './data.ts';
import { THREE, Pieces } from './engine.ts';
import { Stage } from './stage.ts';

/*
 * Fx: short-lived visual effects in the build area. For now, the brick confetti on completion.
 */
export const Fx = (() => {
    const GRAVITY = 260;
    const LIFETIME = 3.2;
    const geometry = new THREE.BoxGeometry(2.4, 2.4, 2.4);
    const particles: { mesh: Mesh; age: number; velocity: Vector3; spin: Vector3 }[] = [];

    function confetti(center: Vector3, count = 70) {
        for (let i = 0; i < count; i++) {
            const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
            const mesh = new THREE.Mesh(geometry, Pieces.material(color));
            mesh.position.copy(center);
            const angle = Math.random() * Math.PI * 2;
            const speed = 25 + Math.random() * 70;
            particles.push({
                mesh, age: 0,
                velocity: new THREE.Vector3(Math.cos(angle) * speed, 90 + Math.random() * 120, Math.sin(angle) * speed),
                spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4)
            });
            Stage.scene.add(mesh);
        }
    }

    function tick(dt: number) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.age += dt;
            if (p.age >= LIFETIME) {
                Stage.scene.remove(p.mesh);
                particles.splice(i, 1);
                continue;
            }
            const resting = p.mesh.position.y <= 1.2 && p.velocity.y <= 0;
            if (resting) {
                p.mesh.position.y = 1.2;
            } else {
                p.velocity.y -= GRAVITY * dt;
                p.mesh.position.addScaledVector(p.velocity, dt);
                p.mesh.rotation.x += p.spin.x * dt;
                p.mesh.rotation.y += p.spin.y * dt;
                p.mesh.rotation.z += p.spin.z * dt;
            }
            const fade = Math.min(1, (LIFETIME - p.age) / 0.4);
            p.mesh.scale.setScalar(fade);
        }
    }

    function clear() {
        particles.forEach(p => Stage.scene.remove(p.mesh));
        particles.length = 0;
    }

    return { confetti, tick, clear };
})();
