import React, { useRef, useMemo, useEffect } from 'react';
import ThemeMaterial from './ThemeMaterial';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export default function D10({ isRolling, result, rotXRef, rotYRef, onFaceProjections, theme, isActive }) {
    const groupRef = useRef();
    const targetQuaternion = useRef(new THREE.Quaternion());
    const { size } = useThree();

    const { geometry, faceNormals, faceCenters } = useMemo(() => {
        const radius = 1.6;
        const hTop = 1.4;
        const hEq = 0.2;

        const top = new THREE.Vector3(0, hTop, 0);
        const bottom = new THREE.Vector3(0, -hTop, 0);
        const eq = [];
        for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI * 2) / 10;
            const y = (i % 2 === 0) ? hEq : -hEq;
            eq.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
        }

        const positions = [];
        function addTri(vA, vB, vC) {
            positions.push(vA.x, vA.y, vA.z);
            positions.push(vB.x, vB.y, vB.z);
            positions.push(vC.x, vC.y, vC.z);
        }

        for (let i = 0; i < 10; i++) {
            const prev = (i + 9) % 10;
            const next = (i + 1) % 10;
            if (i % 2 === 0) {
                addTri(eq[next], top, eq[i]);
                addTri(eq[i], top, eq[prev]);
            } else {
                addTri(eq[prev], bottom, eq[i]);
                addTri(eq[i], bottom, eq[next]);
            }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geom.computeVertexNormals();

        const posArr = geom.attributes.position.array;
        const fNormals = [];
        const fCenters = [];
        const faceMap = new Map();

        for (let i = 0; i < posArr.length; i += 9) {
            const vA = new THREE.Vector3(posArr[i], posArr[i + 1], posArr[i + 2]);
            const vB = new THREE.Vector3(posArr[i + 3], posArr[i + 4], posArr[i + 5]);
            const vC = new THREE.Vector3(posArr[i + 6], posArr[i + 7], posArr[i + 8]);

            const center = new THREE.Vector3().addVectors(vA, vB).add(vC).divideScalar(3);
            const cb = new THREE.Vector3().subVectors(vC, vB);
            const ab = new THREE.Vector3().subVectors(vA, vB);
            let n = new THREE.Vector3().crossVectors(cb, ab).normalize();

            if (n.dot(center) < 0) n.negate();

            const key = `${n.x.toFixed(2)}_${n.y.toFixed(2)}_${n.z.toFixed(2)}`;
            if (!faceMap.has(key)) {
                faceMap.set(key, { normal: n, centers: [] });
            }
            faceMap.get(key).centers.push(center);
        }

        for (const [key, data] of faceMap.entries()) {
            fNormals.push(data.normal);
            const pct = new THREE.Vector3();
            data.centers.forEach(c => pct.add(c));
            pct.divideScalar(data.centers.length);
            fCenters.push(pct);
        }

        return { geometry: geom, faceNormals: fNormals, faceCenters: fCenters };
    }, []);

    useEffect(() => {
        if (isRolling || result === '?') return;

        // For D10, results are usually 0-9.
        // Assuming result is passed as "0" to "9", we index 0 to 9.
        // Wait, App.js uses 1..16 currently. We will refactor App.js to use indices 0..N-1 shortly.
        // Instead of parsing as face index directly from 1-based results, 
        // let's pass a safe index or use result string. 
        // In App.js we will pass resultIndex (0 based) to avoid parsing strings like "00".
        const idx = parseInt(result) - 1;
        if (isNaN(idx) || idx < 0 || idx >= faceNormals.length) return;

        const q = new THREE.Quaternion().setFromUnitVectors(
            faceNormals[idx].clone(),
            new THREE.Vector3(0, 0, 1)
        );
        targetQuaternion.current.copy(q);
        if (rotXRef) rotXRef.current = 0;
        if (rotYRef) rotYRef.current = 0;
    }, [isRolling, result, faceNormals, rotXRef, rotYRef]);

    useFrame(({ camera, invalidate }, delta) => {
        if (!groupRef.current) return;
        if (!isActive) return;
        invalidate();

        if (isRolling) {
            groupRef.current.rotation.x += delta * 14;
            groupRef.current.rotation.y += delta * 18;
            groupRef.current.rotation.z += delta * 10;
        } else if (result !== '?') {
            const gestureQ = new THREE.Quaternion().setFromEuler(
                new THREE.Euler(rotXRef?.current ?? 0, rotYRef?.current ?? 0, 0, 'YXZ')
            );
            const settled = targetQuaternion.current.clone().premultiply(gestureQ);
            groupRef.current.quaternion.slerp(settled, delta * 8);
        } else {
            const rx = (rotXRef?.current ?? 0);
            const ry = (rotYRef?.current ?? 0);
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

        if (onFaceProjections) {
            groupRef.current.updateMatrixWorld(true);
            const projections = faceCenters.map((center, i) => {
                const worldPos = center.clone().applyMatrix4(groupRef.current.matrixWorld);
                const worldNormal = faceNormals[i].clone().transformDirection(groupRef.current.matrixWorld);
                const toCam = new THREE.Vector3().subVectors(camera.position, worldPos).normalize();
                const visible = worldNormal.dot(toCam) > 0.05;

                const projected = worldPos.clone().project(camera);
                const x = (projected.x * 0.5 + 0.5) * size.width;
                const y = (-projected.y * 0.5 + 0.5) * size.height;

                // Pass the index `i` back to App.js, App.js handles the labels!
                return { index: i, x, y, visible };
            });
            onFaceProjections(projections);
        }
    });

    return (
        <group ref={groupRef}>
            <mesh geometry={geometry}>
                <ThemeMaterial theme={theme} />
            </mesh>
        </group>
    );
}
