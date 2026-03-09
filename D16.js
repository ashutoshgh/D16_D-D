import React, { useRef, useMemo, useEffect } from 'react';
import ThemeMaterial from './ThemeMaterial';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export default function D16({ isRolling, result, rotXRef, rotYRef, onFaceProjections, theme, isActive }) {
    const groupRef = useRef();
    const targetQuaternion = useRef(new THREE.Quaternion());
    const { size } = useThree();

    // Build a 16-faced octagonal bipyramid: flat-shaded, each face a triangle
    const { geometry, faceNormals, faceCenters } = useMemo(() => {
        const radius = 1.3;
        const height = 1.3;

        const apex = new THREE.Vector3(0, height, 0);
        const nadir = new THREE.Vector3(0, -height, 0);
        const ring = [];
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
            ring.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
        }

        const positions = [];
        const normals = [];
        const fNormals = [];
        const fCenters = [];

        const addFace = (vA, vB, vC) => {
            const cb = new THREE.Vector3().subVectors(vC, vB);
            const ab = new THREE.Vector3().subVectors(vA, vB);
            let n = new THREE.Vector3().crossVectors(cb, ab).normalize();
            const center = new THREE.Vector3().addVectors(vA, vB).add(vC).divideScalar(3);
            if (n.dot(center) < 0) n.negate();
            fNormals.push(n.clone());
            fCenters.push(center.clone());
            [vA, vB, vC].forEach(v => {
                positions.push(v.x, v.y, v.z);
                normals.push(n.x, n.y, n.z);
            });
        };

        // Face 1-8: upper hemisphere
        for (let i = 0; i < 8; i++) {
            addFace(apex, ring[i], ring[(i + 1) % 8]);
        }
        // Face 9-16: lower hemisphere
        for (let i = 0; i < 8; i++) {
            addFace(nadir, ring[(i + 1) % 8], ring[i]);
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

        return { geometry: geom, faceNormals: fNormals, faceCenters: fCenters };
    }, []);

    // When the result lands, orient the winning face toward the camera
    useEffect(() => {
        if (isRolling || result === '?') return;
        const idx = parseInt(result) - 1;
        if (idx < 0 || idx >= faceNormals.length) return;
        const q = new THREE.Quaternion().setFromUnitVectors(
            faceNormals[idx].clone(),
            new THREE.Vector3(0, 0, 1)
        );
        targetQuaternion.current.copy(q);
        // Reset gesture offsets so the orientation is preserved cleanly
        if (rotXRef) rotXRef.current = 0;
        if (rotYRef) rotYRef.current = 0;
    }, [isRolling, result, faceNormals, rotXRef, rotYRef]);

    useFrame(({ camera, invalidate }, delta) => {
        if (!groupRef.current) return;
        if (!isActive) return;
        invalidate();

        if (isRolling) {
            // Wild spin while rolling
            groupRef.current.rotation.x += delta * 14;
            groupRef.current.rotation.y += delta * 18;
            groupRef.current.rotation.z += delta * 10;
        } else if (result !== '?') {
            // Smoothly settle to target face, then allow manual rotation on top
            const gestureQ = new THREE.Quaternion().setFromEuler(
                new THREE.Euler(rotXRef?.current ?? 0, rotYRef?.current ?? 0, 0, 'YXZ')
            );
            const settled = targetQuaternion.current.clone().premultiply(gestureQ);
            groupRef.current.quaternion.slerp(settled, delta * 8);
        } else {
            // Idle: gentle auto-wobble + user gesture control
            const rx = (rotXRef?.current ?? 0);
            const ry = (rotYRef?.current ?? 0);
            // If no gesture, do a slow auto-rotate
            if (Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01) {
                groupRef.current.rotation.y += delta * 0.5;
                groupRef.current.rotation.x = Math.sin(camera.position.y + delta) * 0.15;
            } else {
                const gestureQ = new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(rx, ry, 0, 'YXZ')
                );
                groupRef.current.quaternion.slerp(gestureQ, delta * 12);
            }
        }

        // Project all 16 face centers to 2D canvas-local coords
        if (onFaceProjections) {
            groupRef.current.updateMatrixWorld(true);
            const projections = faceCenters.map((center, i) => {
                const worldPos = center.clone().applyMatrix4(groupRef.current.matrixWorld);
                const worldNormal = faceNormals[i].clone().transformDirection(groupRef.current.matrixWorld);
                const toCam = new THREE.Vector3().subVectors(camera.position, worldPos).normalize();
                const visible = worldNormal.dot(toCam) > 0.05; // face-culled

                const projected = worldPos.clone().project(camera);
                const x = (projected.x * 0.5 + 0.5) * size.width;
                const y = (-projected.y * 0.5 + 0.5) * size.height;

                return { num: i + 1, x, y, visible };
            });
            onFaceProjections(projections);
        }
    });

    return (
        <group ref={groupRef}>
            {/* Main die body - flat shaded so each face has a distinct shade */}
            <mesh geometry={geometry}>
                <meshStandardMaterial
                    color="#E94057"
                    metalness={0.5}
                    roughness={0.15}
                    flatShading={true}
                />
            </mesh>
            {/* Edge lines for face definition */}
            <mesh geometry={geometry}>
                <meshBasicMaterial color="#FF8FA3" wireframe={true} opacity={0.3} transparent={true} />
            </mesh>
        </group>
    );
}
