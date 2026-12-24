import React from 'react';
import { SceneCanvas } from './components/SceneCanvas';
import { HUD } from './components/HUD';

export function App() {
  return (
    <main className="app-root">
      <SceneCanvas />
      <HUD />
    </main>
  );
}

export default App;
