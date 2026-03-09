import React, { useRef, useMemo, useEffect } from 'react';
import ThemeMaterial from './ThemeMaterial';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export default function D4({ isRolling, result, rotXRef, rotYRef, onFaceProjections, theme, isActive }) {
    const groupRef = useRef();
    const targetQuaternion = useRef(new THREE.Quaternion());
    const { size } = useThree();

    const { geometry, faceNormals, faceCenters } = useMemo(() => {
        const geom = new THREE.TetrahedronGeometry(1.4, 0).toNonIndexed();
        geom.computeVertexNormals();

        const positions = geom.attributes.position.array;
        const fNormals = [];
        const fCenters = [];
        const faceMap = new Map();

        for (let i = 0; i < positions.length; i += 9) {
            const vA = new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2]);
            const vB = new THREE.Vector3(positions[i + 3], positions[i + 4], positions[i + 5]);
            const vC = new THREE.Vector3(positions[i + 6], positions[i + 7], positions[i + 8]);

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
        const idx = parseInt(result) - 1;
        if (idx < 0 || idx >= faceNormals.length) return;
        // D4 faces land differently, often we want the face *pointing up* or *down*.
        // Actually, our logic sets the "winning" face pointing to the CAMERA so the user can see it!
        // This makes it extremely consistent.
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

                return { num: i + 1, x, y, visible };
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
