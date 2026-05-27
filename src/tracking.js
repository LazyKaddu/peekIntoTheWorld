import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision';

export async function initFaceTracking(onFaceFrame) {
  try {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm"
    );
    
    const faceDetector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
        delegate: "GPU"
      },
      runningMode: "VIDEO"
    });

    // Create an invisible in-memory video element for MediaPipe processing
    const videoElement = document.createElement('video');
    videoElement.width = 640;
    videoElement.height = 480;
    videoElement.autoplay = true;
    videoElement.playsInline = true;
    videoElement.id = 'webcam';

    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    videoElement.srcObject = stream;

    let lastVideoTime = -1;

    function predictLoop() {
      if (videoElement.currentTime !== lastVideoTime) {
        lastVideoTime = videoElement.currentTime;
        const detections = faceDetector.detectForVideo(videoElement, performance.now()).detections;

        if (detections && detections.length > 0) {
          const bbox = detections[0].boundingBox;
          const cx = bbox.originX + bbox.width / 2;
          const cy = bbox.originY + bbox.height / 2;

          onFaceFrame({
            detected: true,
            x: -((cx / 640) * 2 - 1), // Mirror-inverted normalized X (-1 to 1)
            y: -((cy / 480) * 2 - 1)  // Normalized Y (-1 to 1)
          });
        } else {
          onFaceFrame({ detected: false });
        }
      }
      requestAnimationFrame(predictLoop);
    }

    videoElement.addEventListener("loadeddata", predictLoop);

  } catch (error) {
    console.error("Tracking error:", error);
  }
}