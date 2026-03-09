import React from 'react';

export default function ThemeMaterial({ theme }) {
    if (!theme) return <meshStandardMaterial color="#ffffff" roughness={0.1} metalness={0.1} flatShading />;

    if (theme.material === 'physical') {
        return (
            <meshPhysicalMaterial
                color={theme.color}
                transmission={theme.transmission || 0}
                opacity={theme.opacity || 1}
                transparent={theme.transparent || false}
                roughness={theme.roughness || 0}
                metalness={theme.metalness || 0}
                thickness={theme.thickness || 0}
                flatShading={true}
            />
        );
    }

    return (
        <meshStandardMaterial
            color={theme.color}
            roughness={theme.roughness || 0.1}
            metalness={theme.metalness || 0.1}
            flatShading={true}
        />
    );
}
