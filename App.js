import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  PanResponder, Animated, Dimensions, ScrollView
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Canvas } from '@react-three/fiber';

// Import all dice
import D4 from './D4';
import D6 from './D6';
import D8 from './D8';
import D10 from './D10';
import D12 from './D12';
import D16 from './D16';
import D20 from './D20';
import D100 from './D100';

// ── constants ──────────────────────────────────────────────────────────────
const { width: SCREEN_W } = Dimensions.get('window');
const CANVAS_SIZE = Math.min(SCREEN_W * 0.88, 340);
const CANVAS_SIZE_WIDE = Math.min(SCREEN_W * 0.95, 400); // wider for D100

const DICE_CONFIG = {
  D4: { sides: 4, component: D4, labels: ['1', '2', '3', '4'] },
  D6: { sides: 6, component: D6, labels: ['1', '2', '3', '4', '5', '6'] },
  D8: { sides: 8, component: D8, labels: ['1', '2', '3', '4', '5', '6', '7', '8'] },
  D10: { sides: 10, component: D10, labels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] },
  D12: { sides: 12, component: D12, labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] },
  D16: { sides: 16, component: D16, labels: Array.from({ length: 16 }, (_, i) => String(i + 1)) },
  D20: { sides: 20, component: D20, labels: Array.from({ length: 20 }, (_, i) => String(i + 1)) },
  D100: { sides: 10, component: D100, labels: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'] },
};
const DICE_KEYS = ['D4', 'D6', 'D8', 'D10', 'D12', 'D20', 'D100', 'D16'];

const THEMES = {
  'Classic': {
    material: 'standard',
    color: '#ffffff',
    roughness: 0.1,
    metalness: 0.1,
    labelColor: '#000000',
    labelShadowColor: 'transparent',
    labelShadowRadius: 0,
  },
  'Royal Ruby': {
    material: 'physical',
    color: '#8a0303',
    transmission: 0.8,
    opacity: 1,
    transparent: true,
    roughness: 0.1,
    metalness: 0.1,
    thickness: 2.0,
    labelColor: '#FFD700',
    labelShadowColor: '#D4AF37',
    labelShadowRadius: 2,
  },
  'Cosmic Galaxy': {
    material: 'standard',
    color: '#1a0b2e',
    roughness: 0.3,
    metalness: 0.5,
    labelColor: '#FFFFFF',
    labelShadowColor: '#00FFFF',
    labelShadowRadius: 8,
  },
  'Toxic Sludge': {
    material: 'standard',
    color: '#111111',
    roughness: 0.8,
    metalness: 0.0,
    labelColor: '#39ff14',
    labelShadowColor: '#39ff14',
    labelShadowRadius: 10,
  }
};
const THEME_KEYS = Object.keys(THEMES);

// Pre-create 20 Animated pairs (max faces is 20)
const FACE_ANIMS = Array.from({ length: 20 }, () => ({
  x: new Animated.Value(-200),
  y: new Animated.Value(-200),
  opacity: new Animated.Value(0),
}));

// ── component ──────────────────────────────────────────────────────────────
export default function App() {
  const [activeThemeKey, setActiveThemeKey] = useState('Classic');
  const [activeDieKey, setActiveDieKey] = useState('D20');
  const [rollResult, setRollResult] = useState('?');
  const [isRolling, setIsRolling] = useState(false);

  const activeConfig = DICE_CONFIG[activeDieKey];
  const activeTheme = THEMES[activeThemeKey];

  // Refs for gesture-driven rotation (updated without causing re-renders)
  const rotXRef = useRef(0);
  const rotYRef = useRef(0);
  // Separate rotation refs for the D100 ones die (independent rotation)
  const rotXRef2 = useRef(0);
  const rotYRef2 = useRef(0);
  const isRollingRef = useRef(false); // mirrors isRolling for PanResponder closures
  const lastTouch = useRef({ x: 0, y: 0 });

  // Keep isRollingRef in sync
  useEffect(() => { isRollingRef.current = isRolling; }, [isRolling]);

  // Handle switching dice
  const selectDie = (key) => {
    if (isRolling) return;
    setActiveDieKey(key);
    setRollResult(key === 'D100' ? ['?', '?'] : '?');
    rotXRef.current = 0;
    rotYRef.current = 0;
    rotXRef2.current = 0;
    rotYRef2.current = 0;
    Haptics.selectionAsync();
    // Hide all labels immediately on switch
    FACE_ANIMS.forEach(anim => anim.opacity.setValue(0));
  };

  // ── rolling logic ──────────────────────────────────────────────────────
  const rollDice = () => {
    if (isRolling) return;
    setIsRolling(true);
    setRollResult(activeDieKey === 'D100' ? ['?', '?'] : '?');
    rotXRef.current = 0;
    rotYRef.current = 0;
    rotXRef2.current = 0;
    rotYRef2.current = 0;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    setTimeout(() => {
      if (activeDieKey === 'D100') {
        const tens = Math.floor(Math.random() * 10) + 1;
        const ones = Math.floor(Math.random() * 10) + 1;
        finishRoll([tens, ones]);
      } else {
        const final = Math.floor(Math.random() * activeConfig.sides) + 1;
        finishRoll(final);
      }
    }, 1800);
  };

  const finishRoll = (result) => {
    setRollResult(result);
    setIsRolling(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  // ── gesture handling ───────────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        lastTouch.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
      },
      onPanResponderMove: (evt) => {
        if (isRollingRef.current) return;
        const dx = evt.nativeEvent.pageX - lastTouch.current.x;
        const dy = evt.nativeEvent.pageY - lastTouch.current.y;
        lastTouch.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
        rotYRef.current += dx * 0.012;
        rotXRef.current += dy * 0.012;
      },
      onPanResponderRelease: () => { },
    })
  ).current;

  // ── face projection callback ───────────────────────────────────────────
  const handleFaceProjections = useCallback((projections, offset = 0) => {
    projections.forEach((p, i) => {
      const idx = offset + i;
      if (FACE_ANIMS[idx]) {
        FACE_ANIMS[idx].x.setValue(p.x - 10);
        FACE_ANIMS[idx].y.setValue(p.y - 10);
        FACE_ANIMS[idx].opacity.setValue(p.visible ? 1 : 0);
      }
    });
  }, []);

  // ── button state ───────────────────────────────────────────────────────
  const disabled = isRolling;
  const buttonLabel = isRolling ? 'Rolling...' : `ROLL ${activeDieKey}`;

  // ── render ─────────────────────────────────────────────────────────────
  const isResultReady = !isRolling && (Array.isArray(rollResult) ? rollResult[0] !== '?' : rollResult !== '?');

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient
        colors={['#0F2027', '#203A43', '#2C5364']}
        style={StyleSheet.absoluteFill}
      />

      {/* ── header ── */}
      <View style={styles.header}>
        <Text style={styles.title}>D&D Dice</Text>
        <Text style={styles.subtitle}>Roll your polyhedral dice</Text>
      </View>

      {/* ── theme selector ── */}
      <View style={styles.selectorContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorScroll}>
          {THEME_KEYS.map(key => {
            const isActive = key === activeThemeKey;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setActiveThemeKey(key)}
                style={[styles.selectorButton, isActive && styles.selectorButtonActive]}
                disabled={isRolling}
              >
                <Text style={[styles.selectorText, isActive && styles.selectorTextActive]}>{key}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── die selector ── */}
      <View style={[styles.selectorContainer, { marginTop: 10, marginBottom: 20 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorScroll}>
          {DICE_KEYS.map(key => {
            const isActive = key === activeDieKey;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => selectDie(key)}
                style={[styles.selectorButton, isActive && styles.selectorButtonActive]}
                disabled={isRolling}
              >
                <Text style={[styles.selectorText, isActive && styles.selectorTextActive]}>{key}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── dice area ── */}
      <View style={styles.diceContainer}>
        <View style={{
          width: CANVAS_SIZE_WIDE,
          height: CANVAS_SIZE_WIDE,
          overflow: 'visible',
        }}>
          <Canvas
            style={{
              width: CANVAS_SIZE_WIDE,
              height: CANVAS_SIZE_WIDE,
            }}
            camera={{ position: [0, 0, 5], fov: 55 }}
            gl={{ antialias: true }}
            frameloop="demand"
          >
            <ambientLight intensity={0.55} />
            <directionalLight position={[5, 8, 5]} intensity={1.3} />
            <directionalLight position={[-5, -5, 5]} intensity={0.4} color="#FF8FA3" />

            {/* Pre-render all dice — toggle visibility for instant switching */}
            {DICE_KEYS.filter(k => k !== 'D100').map(key => {
              const Comp = DICE_CONFIG[key].component;
              const isActive = activeDieKey === key;
              return (
                <group key={key} visible={isActive}>
                  <Comp
                    isRolling={isActive && isRolling}
                    result={isActive ? rollResult : '?'}
                    rotXRef={rotXRef}
                    rotYRef={rotYRef}
                    theme={activeTheme}
                    isActive={isActive}
                    onFaceProjections={isActive ? (proj) => handleFaceProjections(proj, 0) : undefined}
                  />
                </group>
              );
            })}

            {/* D100 mode: tens + ones dice */}
            <group visible={activeDieKey === 'D100'}>
              <group position={[-1.1, 0, 0]} scale={[0.7, 0.7, 0.7]}>
                <D100
                  isRolling={activeDieKey === 'D100' && isRolling}
                  result={activeDieKey === 'D100' ? rollResult[0] : '?'}
                  rotXRef={rotXRef}
                  rotYRef={rotYRef}
                  theme={activeTheme}
                  isActive={activeDieKey === 'D100'}
                  onFaceProjections={activeDieKey === 'D100' ? (proj) => handleFaceProjections(proj, 0) : undefined}
                />
              </group>
              <group position={[1.1, 0, 0]} scale={[0.7, 0.7, 0.7]}>
                <D10
                  isRolling={activeDieKey === 'D100' && isRolling}
                  result={activeDieKey === 'D100' ? rollResult[1] : '?'}
                  rotXRef={rotXRef2}
                  rotYRef={rotYRef2}
                  theme={activeTheme}
                  isActive={activeDieKey === 'D100'}
                  onFaceProjections={activeDieKey === 'D100' ? (proj) => handleFaceProjections(proj, 10) : undefined}
                />
              </group>
            </group>
          </Canvas>

          {/* ── Face labels ── */}
          {activeDieKey === 'D100' ? (
            <>
              {FACE_ANIMS.slice(0, 10).map((anim, i) => (
                <Animated.Text
                  key={`t_${i}`}
                  style={[
                    styles.faceLabel,
                    {
                      opacity: anim.opacity,
                      transform: [{ translateX: anim.x }, { translateY: anim.y }],
                      color: activeTheme.labelColor,
                      textShadowColor: activeTheme.labelShadowColor,
                      textShadowRadius: activeTheme.labelShadowRadius,
                    },
                  ]}
                  pointerEvents="none"
                >
                  {DICE_CONFIG.D100.labels[i]}
                </Animated.Text>
              ))}
              {FACE_ANIMS.slice(10, 20).map((anim, i) => (
                <Animated.Text
                  key={`o_${i}`}
                  style={[
                    styles.faceLabel,
                    {
                      opacity: anim.opacity,
                      transform: [{ translateX: anim.x }, { translateY: anim.y }],
                      color: activeTheme.labelColor,
                      textShadowColor: activeTheme.labelShadowColor,
                      textShadowRadius: activeTheme.labelShadowRadius,
                    },
                  ]}
                  pointerEvents="none"
                >
                  {DICE_CONFIG.D10.labels[i]}
                </Animated.Text>
              ))}
            </>
          ) : (
            FACE_ANIMS.slice(0, activeConfig.sides).map((anim, i) => (
              <Animated.Text
                key={i}
                style={[
                  styles.faceLabel,
                  {
                    opacity: anim.opacity,
                    transform: [{ translateX: anim.x }, { translateY: anim.y }],
                    color: activeTheme.labelColor,
                    textShadowColor: activeTheme.labelShadowColor,
                    textShadowRadius: activeTheme.labelShadowRadius,
                  },
                ]}
                pointerEvents="none"
              >
                {activeConfig.labels[i]}
              </Animated.Text>
            ))
          )}

          <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
        </View>

        {/* Result label */}
        {isResultReady && (
          <Text style={styles.resultText}>
            {activeDieKey === 'D100'
              ? `${DICE_CONFIG.D100.labels[rollResult[0] - 1]} ${DICE_CONFIG.D10.labels[rollResult[1] - 1]}`
              : activeConfig.labels[rollResult - 1]
            }
          </Text>
        )}
      </View>

      {/* ── roll button ── */}
      <View style={styles.bottomContainer}>
        <TouchableOpacity
          style={[styles.rollButton, disabled && styles.disabledButton]}
          onPress={rollDice}
          activeOpacity={0.8}
          disabled={disabled}
        >
          <Text style={styles.rollButtonText}>{buttonLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
// ── styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F2027' },
  header: {
    marginTop: 80,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 48, fontWeight: '900', color: '#FFF',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 18, color: '#E0E0E0',
    marginTop: 8, fontWeight: '500', letterSpacing: 1,
  },
  testBadge: {
    marginTop: 8, fontSize: 11, color: '#F27121',
    fontWeight: '700', letterSpacing: 2,
    borderWidth: 1, borderColor: '#F27121',
    paddingHorizontal: 10, paddingVertical: 2, borderRadius: 6,
  },
  selectorContainer: {
    height: 60,
    marginTop: 20,
  },
  selectorScroll: {
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  selectorButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectorButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderColor: '#FFF',
  },
  selectorText: {
    color: '#E0E0E0',
    fontWeight: '700',
    fontSize: 16,
  },
  selectorTextActive: {
    color: '#FFF',
    textShadowColor: '#FFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  diceContainer: {

    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Absolutely positioned face labels — live inside the canvas wrapper View
  faceLabel: {
    position: 'absolute',
    left: 0, top: 0,           // base; transform handles actual positioning
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: '#000',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    width: 20, textAlign: 'center',
  },
  resultText: {
    marginTop: 12,
    fontSize: 52, fontWeight: '900', color: '#FFF',
    textShadowColor: '#E94057',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 22,
  },
  bottomContainer: { paddingBottom: 80, paddingHorizontal: 40 },
  rollButton: {
    backgroundColor: '#FFF', paddingVertical: 20,
    borderRadius: 35, alignItems: 'center',
    shadowColor: '#FFF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 5,
  },
  disabledButton: { backgroundColor: '#555', shadowOpacity: 0, elevation: 0 },
  rollButtonText: {
    fontSize: 20, fontWeight: '900', color: '#0F2027',
    letterSpacing: 1.5, textTransform: 'uppercase',
  },
});
