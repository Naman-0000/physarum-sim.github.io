import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stats, Stars, Sphere } from '@react-three/drei';
import * as THREE from 'three';

const AGENT_COUNT = 3000;
const BOUNDS = 60;

function SimulationEngine() {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const foodRef = useRef<THREE.Mesh>(null!);
  
  // 1. Interactive State: The "Target" the swarm is hunting
  const [targetPos, setTargetPos] = useState(new THREE.Vector3(0, 5, 0));
  const { raycaster, mouse, camera } = useThree();

  // 2. Mouse Click Logic: Converts 2D click to 3D position
  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    raycaster.setFromCamera(mouse, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // Horizontal floor
    const intersection = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, intersection)) {
      setTargetPos(intersection.clone().add(new THREE.Vector3(0, 2, 0)));
    }
  };

  // 3. Agent Data: Position, Velocity, and Personality
  const agents = useMemo(() => {
    const arr = [];
    for (let i = 0; i < AGENT_COUNT; i++) {
      arr.push({
        pos: new THREE.Vector3().randomDirection().multiplyScalar(Math.random() * 30),
        vel: new THREE.Vector3().randomDirection().multiplyScalar(0.2),
        acc: new THREE.Vector3(),
        maxSpeed: 0.15 + Math.random() * 0.4,
        friction: 0.95 + Math.random() * 0.04
      });
    }
    return arr;
  }, []);

  const dummy = new THREE.Object3D();
  const tempColor = new THREE.Color();

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.1);
    
    // Smoothly move the food to the click position
    if (foodRef.current) foodRef.current.position.lerp(targetPos, 0.1);

    agents.forEach((agent, i) => {
      const distToFood = agent.pos.distanceTo(targetPos);
      
      // --- STEERING BEHAVIORS ---
      if (distToFood < 45) {
        // SEEK: Calculate steering vector toward target
        const desired = new THREE.Vector3()
          .subVectors(targetPos, agent.pos)
          .normalize()
          .multiplyScalar(agent.maxSpeed);
        
        const steer = desired.sub(agent.vel).multiplyScalar(0.1); 
        agent.acc.add(steer);
        
        // COLOR: Shift to Red/Orange when "hunting"
        const intensity = Math.max(0, 1 - distToFood / 40);
        tempColor.setHSL(0.15 - (intensity * 0.15), 1, 0.5); 
      } else {
        // WANDER: Apply slight random noise
        agent.acc.add(new THREE.Vector3().randomDirection().multiplyScalar(0.02));
        tempColor.setHSL(0.45, 0.8, 0.4); // Calm Green
      }

      // --- PHYSICS INTEGRATION ---
      agent.vel.add(agent.acc);
      agent.vel.multiplyScalar(agent.friction); // Simulated air resistance
      agent.vel.clampLength(0, agent.maxSpeed);
      agent.pos.addScaledVector(agent.vel, dt * 60);
      agent.acc.set(0, 0, 0); // Reset for next frame

      // Soft Boundary Check
      if (agent.pos.length() > BOUNDS) {
        agent.pos.setLength(BOUNDS);
        agent.vel.multiplyScalar(-0.5);
      }

      // --- GPU UPDATE ---
      dummy.position.copy(agent.pos);
      // Scale up when close to food
      const s = distToFood < 10 ? 0.8 : 0.4;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      
      meshRef.current.setMatrixAt(i, dummy.matrix);
      meshRef.current.setColorAt(i, tempColor);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <>
      {/* Clickable Floor */}
      <mesh 
        rotation={[-Math.PI / 2, 0, 0]} 
        position={[0, -2, 0]} 
        onPointerDown={handlePointerDown}
      >
        <planeGeometry args={[500, 500]} />
        <meshBasicMaterial transparent opacity={0.05} color="#444" />
      </mesh>

      {/* The Target (Food) */}
      <Sphere ref={foodRef} args={[2.5, 32, 32]}>
        <meshStandardMaterial color="#ff4400" emissive="#ff4400" emissiveIntensity={10} />
        <pointLight intensity={150} distance={100} color="#ff4400" />
      </Sphere>

      {/* The Swarm Agents */}
      <instancedMesh ref={meshRef} args={[null!, null!, AGENT_COUNT]}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshStandardMaterial metalness={0.6} roughness={0.2} />
      </instancedMesh>
    </>
  );
}

export default function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000' }}>
      <Canvas camera={{ position: [0, 60, 100], fov: 45 }}>
        <color attach="background" args={['#010101']} />
        
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        
        <ambientLight intensity={0.3} />
        <directionalLight position={[10, 10, 5]} intensity={1} />
        
        <SimulationEngine />
        
        <OrbitControls makeDefault enableDamping />
        <Stats />
      </Canvas>
      
      {/* Simple UI instructions */}
      <div style={{ position: 'absolute', bottom: 20, left: 20, color: 'white', fontFamily: 'sans-serif', pointerEvents: 'none' }}>
        CLICK ANYWHERE TO MOVE THE TARGET
      </div>
    </div>
  );
}
