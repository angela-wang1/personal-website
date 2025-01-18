import React, { useRef, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import "./App.css";

// Component to Load and Animate a Single GLTF File
const SwayingGLTF = ({ gltfPath, basePosition, index, beatFrequency }) => {
  const groupRef = useRef();

  useEffect(() => {
    const loader = new GLTFLoader();
    loader.load(
      gltfPath,
      (gltf) => {
        // Adjust the scale of the loaded model
        gltf.scene.scale.set(0.3, 0.3, 0.3);
        groupRef.current.add(gltf.scene);
      },
      undefined,
      (error) => {
        console.error("Error loading GLTF model:", error);
      }
    );
  }, [gltfPath]);

  // Animate the swaying dance motion
  useFrame(({ clock }) => {
    if (groupRef.current) {
      const time = clock.getElapsedTime();
      const swayAmplitude = 0.2; // Amplitude of the swaying motion
      const swayOffset = index * 0.3; // Phase offset for staggering

      // Apply swaying motion synchronized to the beat
      groupRef.current.rotation.z = Math.sin(time * beatFrequency * 2 * Math.PI + swayOffset) * swayAmplitude;

      // Ensure the position remains stable in the circle
      groupRef.current.position.set(...basePosition);
    }
  });

  return <group ref={groupRef} position={basePosition} />;
};

// Component to Create a Circle of Dancing and Swaying GLTF Models
const ShyGuyCircle = ({ gltfPath, count, radius, beatFrequency }) => {
  const groupRef = useRef();

  // Rotate the entire circle clockwise
  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y -= 0.03; // Clockwise rotation
    }
  });

  // Calculate positions for "count" models arranged in a circle
  const basePositions = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2; // Divide circle into equal parts
    return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius]; // X, Y, Z positions
  });

  return (
    <group ref={groupRef}>
      {basePositions.map((basePosition, index) => (
        <SwayingGLTF
          key={index}
          gltfPath={gltfPath}
          basePosition={basePosition}
          index={index}
          beatFrequency={beatFrequency}
        />
      ))}
    </group>
  );
};

function App() {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const toggleAudio = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const bpm = 123;
  const beatFrequency = bpm / 60; 

  return (
    <div className="App">
      <Canvas camera={{ position: [0, 5, 15], fov: 75 }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[2, 5, 2]} intensity={8} />

        {/* Circle of Dancing and Swaying Shy Guys */}
        <ShyGuyCircle gltfPath="/shy_guy/scene.gltf" count={8} radius={8} beatFrequency={beatFrequency} />

        <OrbitControls enableZoom={true} />
        <Environment preset="sunset" />
      </Canvas>

      <div className="overlay">
        <h1>Angela Wang</h1>
        <p>Software Engineer | VERY wip</p>
        <button className="audio-button" onClick={toggleAudio}>
          <img
            src={isPlaying ? "/volume_unmute.svg" : "/volume_mute.svg"}
            alt={isPlaying ? "Pause" : "Play"}
            className="audio-icon"
          />
        </button>
      </div>

      <audio ref={audioRef} src="/deep-techno-house-228179.mp3" loop />
    </div>
  );
}

export default App;
