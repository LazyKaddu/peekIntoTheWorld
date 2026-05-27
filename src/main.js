import { initFaceTracking } from './tracking.js';
import { initEngine } from './scene.js';

export const faceData = { x: 0, y: 0, detected: false };

async function startApp() {

  initEngine();

  await initFaceTracking((coords) => {
    faceData.detected = coords.detected;
    
    if (coords.detected) {
      faceData.x = coords.x;
      faceData.y = coords.y;
      console.log("the face coordinates are "+coords.x +","+coords.y);
    }
  });
}

startApp();