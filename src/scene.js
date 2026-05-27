import {
    Engine,
    Scene,
    Color3,
    Color4,
    FreeCamera,
    Vector3,
    Quaternion,
    DirectionalLight,
    MeshBuilder,
    StandardMaterial,
    Texture,
    Vector4,
    SceneLoader,
    Scalar,
    DefaultRenderingPipeline,
    ColorGradingTexture,
    GlowLayer
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { generateNoiseTerrain } from './world.js';
import { faceData } from './main.js';

let scene, camera, engine;
const models = {};

const targetCamPos = new Vector3(0, 0, 8);
const LERP_FACTOR = 0.1;

// 🛠️ WATER PROFILE CONFIGURATION
// Island surfaceY humne 12 rakha tha, toh paani ka level island ke base (Y = 10) par stop hona chahiye
export const activeFishes = [];
const WATER_LEVEL = 10.0;

export async function initEngine() {
    const canvas = document.getElementById('renderCanvas');
    if (!canvas) return;

    engine = new Engine(canvas, true);
    scene = new Scene(engine);
    // 🛠️ THE FIXED ATMOSPHERE: Clear background ab space sky blue hoga na ki deep water blue
    scene.clearColor = new Color4(0.5, 0.7, 0.9, 1.0);
    
    // Camera setup facing down the Z-axis
    camera = new FreeCamera('underwaterCam', new Vector3(0, 5, 8), scene); // Halka sa upar se angle dene ke liye Y=5 kiya
    camera.inputs.clear();
    
    // Lighting
    scene.ambientColor = new Color3(0.2, 0.4, 0.6);
    const sun = new DirectionalLight("sun", new Vector3(-1, -2, -1), scene);
    sun.position = new Vector3(10, 20, 10);
    sun.intensity = 1.4;
    
    const gl = new GlowLayer("glow", scene);
    gl.intensity = 0.1;
    // --- 🛠️ NEW: PHYSICAL WATER SURFACE PLANE LAYER ---
    // Yeh layer upar se dekhne par ek actual transparent paani ki chadar jaisi dikhegi
    const waterSurface = MeshBuilder.CreatePlane("waterSurface", { width: 100, height: 100 }, scene);
    waterSurface.position.set(0, WATER_LEVEL, 0);
    waterSurface.rotation.x = Math.PI / 2; // Flat grid layout orientation

    const waterMat = new StandardMaterial("waterMat", scene);
    waterMat.diffuseColor = new Color3(0.05, 0.2, 0.4);
    waterMat.alpha = 0.6; // Transparent rendering factor
    waterMat.backFaceCulling = false; // Dono taraf se visible rahega paani
    waterSurface.material = waterMat;

    // GENERATE TEXTURED CUBES PIPELINE
    const cubeTypes = ["sand", "stone", "pinkCoral", "blueCoral", "purpleCoral", "yellowCoral", "oak_log", "oak_leaves"];
    const textureFiles = {
        sand: "sand.png", stone: "stone.png", pinkCoral: "pink_coral.png",
        blueCoral: "blue_coral.png", purpleCoral: "purple_coral.png",
        yellowCoral: "yellow_coral.png", oak_log: "oak_log.png", oak_leaves: "oak_leaves.png"
    };

    cubeTypes.forEach(type => {
        const faceUV = new Array(6).fill(new Vector4(0, 0, 1, 1));
        const masterCube = MeshBuilder.CreateBox(type, { size: 1, faceUV, wrap: true }, scene);
        masterCube.setEnabled(false);
        masterCube.alwaysSelectAsActiveMesh = true;

        const material = new StandardMaterial(`${type}Mat`, scene);
        const texture = new Texture(`textures/${textureFiles[type]}`, scene);
        texture.updateSamplingMode(Texture.NEAREST_SAMPLINGMODE);
        texture.wrapU = Texture.WRAP_ADDRESSMODE;
        texture.wrapV = Texture.WRAP_ADDRESSMODE;

        material.diffuseTexture = texture;
        material.specularColor = new Color3(0, 0, 0);
        material.ambientColor = new Color3(1, 1, 1);

        masterCube.material = material;
        models[type] = masterCube;
    });

    // ASYNC LOADING FOR GLB ASSETS
    const glbAssets = ["kelp", "seagrass", "sea_lantern"];
    for (const asset of glbAssets) {
        try {
            const container = await SceneLoader.LoadAssetContainerAsync("blocks/", `${asset}.glb`, scene);
            container.meshes.forEach(mesh => {
                mesh.alwaysSelectAsActiveMesh = true;
                if (mesh.material) {
                    mesh.material.backFaceCulling = false;
                    const subMats = mesh.material.subMaterials ? mesh.material.subMaterials : [mesh.material];
                    subMats.forEach(mat => {
                        mat.hasAlpha = true;
                        mat.useAlphaFromDiffuseTexture = true;
                        if (mat.diffuseTexture) mat.diffuseTexture.hasAlpha = true;
                        if (mat.albedoTexture) mat.albedoTexture.hasAlpha = true;
                    });
                }
            });
            models[asset] = { isContainer: true, data: container };
        } catch (err) {
            console.error(`Failed to load asset container: ${asset}.glb`, err);
        }
    }

    const fishAssets = ["greyfish", "pinkfish", "tetrafish"];
    for (const fish of fishAssets) {
        try {
            // Target folder location path: 'fish/'
            const container = await SceneLoader.LoadAssetContainerAsync("fish/", `${fish}.glb`, scene);
            container.meshes.forEach(mesh => {
                mesh.alwaysSelectAsActiveMesh = true;
                if (mesh.material) mesh.material.backFaceCulling = false;
            });
            models[fish] = { isContainer: true, data: container, isFish: true };
        } catch (err) {
            console.error(`Failed to register fish container: ${fish}.glb`, err);
        }
    }

    generateNoiseTerrain(scene, models);

    // 🛠️ RUNTIME TICK: DYNAMIC HEIGHT BASED UNDERWATER FOG EFFECT
    scene.onBeforeRenderObservable.add(() => {
        // Global face tracking references update matrix

        if (faceData && faceData.detected) {
            targetCamPos.x = -faceData.x * 6.0;
            targetCamPos.y = faceData.y * 4.5 + 7;
            targetCamPos.z = 8.0;
        } else {
            targetCamPos.set(-faceData.x * 7.0, faceData.y * 4.5 + 7, 8); // Floating anchor center point
        }

        camera.position.x = Scalar.Lerp(camera.position.x, targetCamPos.x, LERP_FACTOR);
        camera.position.y = Scalar.Lerp(camera.position.y, targetCamPos.y, LERP_FACTOR);
        camera.position.z = Scalar.Lerp(camera.position.z, targetCamPos.z, LERP_FACTOR);
        camera.setTarget(new Vector3(0, 6, 0));

        // 🛠️ THE CRUCIAL TWEAK: Fog toggles based on Camera vertical position index
        // Agar camera paani ke level se neeche hai, toh underwater deep fog activate karo
        if (camera.position.y < WATER_LEVEL) {
            scene.fogMode = Scene.FOGMODE_EXP2;
            scene.fogColor = new Color3(0.02, 0.08, 0.18);
            scene.fogDensity = 0.04;
            scene.clearColor = new Color4(0.02, 0.08, 0.18, 1.0); // Inside water feel
        } else {
            // Jab camera paani ke upar sky area mein dekhega, toh background fog transparent and clear ho jayegi
            scene.fogMode = Scene.FOGMODE_NONE;
            scene.clearColor = new Color4(0.5, 0.7, 0.9, 1.0); // Beautiful sunny sky layout feel
        }

        const deltaTime = engine.getDeltaTime() / 1000;

        activeFishes.forEach(fishObj => {
            const root = fishObj.rootNode;

            const direction = fishObj.targetPos.subtract(root.position);
            const distance = direction.length();

            if (distance > 0.5) {
                direction.normalize();

                root.position.addInPlace(direction.scale(fishObj.speed * deltaTime));

                // Direct call without BABYLON prefix
                const targetRotationQuaternion = Quaternion.FromLookDirectionLH(direction, Vector3.Up());

                if (!root.rotationQuaternion) {
                    root.rotationQuaternion = Quaternion.Identity();
                }
                // Direct tool mapping
                Quaternion.SlerpToRef(root.rotationQuaternion, targetRotationQuaternion, 0.05, root.rotationQuaternion);

            } else {
                fishObj.targetPos.set(
                    (Math.random() * 30) - 15,
                    (Math.random() * (WATER_LEVEL - 4)) - 2,
                    (Math.random() * 30) - 25
                );
                fishObj.speed = Math.random() * 2 + 1.5;
            }
        });

    });

    // scene.imageProcessingConfiguration.isEnabled = true;
    // scene.imageProcessingConfiguration.toneMappingEnabled = true;
    // scene.imageProcessingConfiguration.toneMappingType = Scene.TONEMAPPING_ACES;

    // const cubeLut = new ColorGradingTexture(
    //     "luts/jellyfish.cube", // Path to your .cube file inside public/textures/
    //     scene
    // );
    // scene.imageProcessingConfiguration.colorGradingTexture = cubeLut;
    // scene.imageProcessingConfiguration.colorGradingEnabled = true;

    // scene.imageProcessingConfiguration.colorGradingWeight = 0.1;

// const pipeline = new DefaultRenderingPipeline(
//         "defaultPipeline", 
//         true, // Keep HDR active for rich emissive glow
//         scene, 
//         [camera]
//     );

    // // 🌟 Bloom Adjustments
    // pipeline.bloomEnabled = true;
    // pipeline.bloomThreshold = 0.55; // Threshold thoda badha diya taaki background fog brightness se blend na ho
    // pipeline.bloomWeight = 0.5;     // Clean natural glow style weight
    // pipeline.bloomKernel = 64;
    // pipeline.bloomScale = 0.5;

    // // 🌊 THE FIXED UNDERWATER TINT: Forcing deep water color weight inside the pipeline
    // // Yeh texture pipeline buffers ke upar se ek heavy aquatic lookup tone layer override karega
    // pipeline.imageProcessingEnabled = true;
    // pipeline.imageProcessing.vignetteEnabled = true;
    // pipeline.imageProcessing.vignetteWeight = 1.5; // Screen edges ko halka dark marine tone dega
    // pipeline.imageProcessing.vignetteColor = new Color4(0.01, 0.05, 0.12, 1.0); // Dark deep water borders

    // // Fast Approximate Anti-Aliasing to clean up pixelated voxel edges
    // pipeline.fxaaEnabled = true;

    // --- YOUR EXISTING CORE ENGINE RUNNER LOOP ---
    engine.runRenderLoop(() => {
        scene.render();
    });

    window.addEventListener('resize', () => {
        engine.resize();
    });
}