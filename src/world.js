import { createNoise2D } from 'simplex-noise';
import alea from 'alea';
import { activeFishes } from './scene.js';
import { Vector3, SceneLoader, Color3 } from '@babylonjs/core';

export function generateNoiseTerrain(scene, models) {

    const WORLD_SEED = "aashish_ocean_reef_2026";
    const prng = alea(WORLD_SEED);
    const plantPrng = alea(WORLD_SEED+"_plant_2026")

    const terrainNoise = createNoise2D(prng);
    const coralPatchNoise = createNoise2D(prng);
    const coralDensityNoise = createNoise2D(prng);
    const plantNoise = createNoise2D(plantPrng);

    // 🛠️ NEW: Noise layer for island surface variation and tree scattering
    const islandNoise = createNoise2D();

    const mapWidth = 60;
    const mapDepth = 70;

    // Ocean Floor Settings
    const terrainFrequency = 0.04;
    const maxTerrainHeight = 6;
    const coralPatchFrequency = 0.04;
    const coralPatchThreshold = 0.4;
    const coralDensityFrequency = 0.45;
    const plantFrequency = 0.1;

    // 🛠️ CONFIGURABLE FLOATING ISLAND VARIABLES
    // Aap in parameters ko jab chaho tab change karke island ko move kar sakte ho!
    const islandConfig = {
        centerX: 0,       // Island ka X-axis center
        centerZ: -40,      // Island ka Z-axis center
        surfaceY: 16,     // Water level se upar ki height (Y-axis location)
        radius: 20,       // Island kitna bada hoga
        frequency: 0.15,  // Island ke edges ki irregularities/shapes ki variation
        treeChance: 0.12  // Sand bed par trees ugane ki probability (12% chance)
    };

    let blockCounter = 0;

    function spawnInstance(type, x, y, z) {
        const assetEntry = models[type];
        if (!assetEntry) return null;

        // Scenario A: Agar load hua asset ek complex GLB container structure hai
        if (assetEntry.isContainer) {
            // Container hierarchy ko scene par unpack karo safely with unique prefix naming
            const entries = assetEntry.data.instantiateModelsToScene(
                () => `${type}_root_instance_${blockCounter++}`,
                false, // Do not clone materials, keep instance linking light weight
                { doNotTrack: false }
            );

            // Pure collection tree structure ka root mesh collect karo location shift karne ke liye
            const rootMesh = entries.rootNodes[0];
            if (rootMesh) {
                rootMesh.position.set(x, y, z);
                rootMesh.rotation.set(0, 0, 0); // Hard bound alignment
            }
            return rootMesh;
        }

        // Scenario B: Agar asset standard direct textured voxel template block mesh hai
        else {
            const instance = assetEntry.createInstance(`${type}_world_instance_${blockCounter++}`);
            instance.position.set(x, y, z);
            return instance;
        }
    }

    // --- MANUAL TREE GENERATION FUNCTION (Minecraft Style) ---
    function growOakTree(baseX, baseY, baseZ) {
        const treeHeight = Math.floor(Math.random() * 3) + 4; // 4 to 6 blocks high trunks

        // 1. Build the Wood Trunk (Oak Logs)
        for (let h = 0; h < treeHeight; h++) {
            const log = spawnInstance("oak_log", baseX, baseY + h, baseZ);
            if (log) log.rotation.set(0, 0, 0);
        }

        // 2. Build the Leaves Canopy (3x3x3 Box matrix overlay on top)
        const leavesCenterY = baseY + treeHeight - 2;

        for (let lx = -2; lx <= 2; lx++) {
            for (let lz = -2; lz <= 2; lz++) {
                for (let ly = 0; ly <= 2; ly++) {

                    // Avoid placing leaves directly where the wood logs are passing through
                    if (lx === 0 && lz === 0 && ly < treeHeight - leavesCenterY) continue;

                    // Corner softening to make the tree look rounder and natural, not a perfect solid brick box
                    if (Math.abs(lx) === 2 && Math.abs(lz) === 2 && ly === 2) continue;

                    const leaf = spawnInstance("oak_leaves", baseX + lx, leavesCenterY + ly, baseZ + lz);
                    if (leaf) leaf.rotation.set(0, 0, 0);
                }
            }
        }
    }

    const chunks = [];
    for (let x = -mapWidth / 2; x <= mapWidth / 2; x++) {
        for (let z = -mapDepth / 2; z <= mapDepth / 2; z++) {
            chunks.push({ x, z });
        }
    }

    let chunkIndex = 0;
    const blocksPerFrame = 25;

    function generateChunk() {
        const endIndex = Math.min(chunkIndex + blocksPerFrame, chunks.length);

        for (let i = chunkIndex; i < endIndex; i++) {
            const { x, z } = chunks[i];

            // ==========================================
            // --- UNDERWATER GENERATION (PASS 1, 2, 3) ---
            // ==========================================
            const baseNoise = terrainNoise(x * terrainFrequency, z * terrainFrequency);
            const sandSurfaceY = Math.floor((baseNoise + 1) * 0.5 * maxTerrainHeight) - 3;
            spawnInstance("sand", x, sandSurfaceY, z);

            for (let y = sandSurfaceY - 1; y >= -6; y--) {
                spawnInstance("stone", x, y, z);
            }

            let hasCoral = false;
            const patchZoneValue = coralPatchNoise(x * coralPatchFrequency, z * coralPatchFrequency);

            if (patchZoneValue > coralPatchThreshold) {
                const densityValue = coralDensityNoise(x * coralDensityFrequency, z * coralDensityFrequency);
                if (densityValue > -0.2) {
                    const coralY = sandSurfaceY;
                    let selectedCoralType = "purpleCoral";
                    if (patchZoneValue > 0.65) selectedCoralType = "pinkCoral";
                    else if (patchZoneValue > 0.60) selectedCoralType = "yellowCoral";
                    else if (patchZoneValue > 0.50) selectedCoralType = "blueCoral";

                    if (Math.random() < 0.05) {
                        const lanternInstance = spawnInstance("sea_lantern", x, coralY + 1, z);
                        if (lanternInstance) lanternInstance.rotation.set(0, 0, 0);
                        hasCoral = true;
                    } else {
                        const coralInstance = spawnInstance(selectedCoralType, x, coralY, z);
                        if (coralInstance) coralInstance.rotation.set(0, 0, 0);
                        hasCoral = true;
                    }
                }
            }

            if (!hasCoral) {
                const plantValue = plantNoise(x * plantFrequency, z * plantFrequency);
                const plantY = sandSurfaceY + 0.5;
                if (plantValue > 0.5) {
                    const plantType = Math.random() < 0.7 ? "seagrass" : "kelp";
                    const plantInstance = spawnInstance(plantType, x, plantY, z);
                    if (plantInstance) plantInstance.rotation.set(0, 0, 0);
                }
            }

            // ==========================================
            // --- 🛠️ PASS 4: PROCEDURAL FLOATING ISLAND ---
            // ==========================================
            // Vector Distance check between current block loop and the island configurations center point
            const dx = x - islandConfig.centerX;
            const dz = z - islandConfig.centerZ;
            const distanceToCenter = Math.sqrt(dx * dx + dz * dz);

            // Noise generator for organic island edges (Torn shoreline layout look)
            const edgeIrregularity = islandNoise(x * islandConfig.frequency, z * islandConfig.frequency) * 2.5;
            const effectiveRadius = islandConfig.radius + edgeIrregularity;

            if (distanceToCenter < effectiveRadius) {
                // Calculate dynamic terrain thickness for the island so it looks natural, not flat
                const thicknessNoise = islandNoise(x * 0.1, z * 0.1);
                const islandThickness = Math.floor((thicknessNoise + 1) * 1.5) + 2; // 2 to 5 blocks deep

                const topY = islandConfig.surfaceY;

                // 1. Drop the top layer of the island (Sand or Grass/Dirt profile, using sand for matching ocean aesthetic)
                const islandTopBlock = spawnInstance("sand", x, topY, z);
                if (islandTopBlock) islandTopBlock.rotation.set(0, 0, 0);

                // 2. Build subterranean support stone layers under the floating island platform
                for (let iy = topY - 1; iy >= topY - islandThickness; iy--) {
                    const islandSubBlock = spawnInstance("stone", x, iy, z);
                    if (islandSubBlock) islandSubBlock.rotation.set(0, 0, 0);
                }

                // 3. Procedural Tree Spawning Check
                // Keep trees slightly away from the absolute edge of the island so they don't float in air
                if (distanceToCenter < effectiveRadius - 3) {
                    // Use a pseudo-random multiplier mapped strictly to coordinates to keep tree distributions uniform
                    const treeNoiseVal = Math.abs(islandNoise(x * 0.8, z * 0.8));

                    if (treeNoiseVal < islandConfig.treeChance) {
                        // Grow tree starting right on top of the island sand platform level!
                        growOakTree(x, topY + 1, z);
                    }
                }
            }
        }

        chunkIndex = endIndex;

        function spawnStaticJellyfish() {
            // Make sure aapka model 'public/blocks/jellyfish.glb' ya 'public/fish/jellyfish.glb' jahan bhi hai, uska mapping check mapped ho
            // Agar aapne use blocks loop me dala hai toh 'jellyfish' name directly accessible hoga:
            const assetEntry = models["jellyfish"] || models["greyfish"]; // Fallback boundary check

            // Agar aapne jellyfish ko alag se scene.js ke loop me add nahi kiya hai, toh direct async loader se fetch karna sabse safe hai:
            SceneLoader.LoadAssetContainerAsync("", "jellyfish.glb", scene).then((container) => {

                const entries = container.instantiateModelsToScene(
                    () => "static_jellyfish_center",
                    false,
                    { doNotTrack: false }
                );

                const rootMesh = entries.rootNodes[0];

                if (rootMesh) {
                    rootMesh.setEnabled(true); // Wake up the node explicitly

                    // 🛠️ YOUR EXACT TARGET COORDINATES
                    rootMesh.position.set(0, 6, 0);

                    // Standard uniform scaling adjustments (Tweak if it looks too small or big)
                    rootMesh.scaling.set(1, 1, 1);



                    // Enable visual child sub-meshes safely
                    const childMeshes = rootMesh.getChildMeshes(false);
                    childMeshes.forEach(mesh => {
                        mesh.setEnabled(true);
                        mesh.alwaysSelectAsActiveMesh = true;

                        if (mesh.material) {
                            // Standard lighting configurations
                            mesh.material.ambientColor = new Color3(1, 1, 1);

                            // 🌟 THE GLOW TRICK: Emissive color set karte hi GlowLayer ise auto-detect kar lega
                            // Aap iska color badal kar neon blue, pink ya pure white (1, 1, 1) rakh sakte ho
                            mesh.material.emissiveColor = new Color3(1.0, 0.5, 0.1); // Beautiful Neon Blue Glow!
                        }
                    });

                    // 🌊 EXTRA TOUCH: Static check ke sath features toggle loop play
                    // Agar jellyfish ke mesh me baked subtle idle pulse animation groups hain, 
                    // toh unhe trigger kar dete hain taaki jagah par khade rehkar soft blow pulse karti rahe!
                    if (entries.animationGroups && entries.animationGroups.length > 0) {
                        entries.animationGroups.forEach(animGroup => {
                            animGroup.start(true, 0.8); // 0.8x speed for slow majestic movement pulse
                        });
                    }

                    console.log("Static Jellyfish perfectly anchored at vector coordinates (0, 8, 0)!");
                }
            }).catch(err => {
                console.error("Could not load static jellyfish layout blueprint:", err);
            });
        }

        function spawnFishEcosystem() {
            const fishTypes = ["greyfish", "pinkfish", "tetrafish"];
            const waterCeiling = 10.0;
            const totalFishToSpawn = 10; // Population thoda badha dete hain taaki easily spot ho sakein

            for (let f = 0; f < totalFishToSpawn; f++) {
                const randomType = fishTypes[Math.floor(Math.random() * fishTypes.length)];
                const assetEntry = models[randomType];

                if (assetEntry && assetEntry.isContainer) {

                    // 1. Unpack asset tree hierarchies dynamically from container blueprint
                    const entries = assetEntry.data.instantiateModelsToScene(
                        () => `${randomType}_fish_instance_${f}`,
                        false,
                        { doNotTrack: false }
                    );

                    const rootMesh = entries.rootNodes[0];

                    if (rootMesh) {
                        rootMesh.setEnabled(true); // Wake up the root container node

                        // Recursively find all visual child meshes and enable them explicitly
                        const childMeshes = rootMesh.getChildMeshes(false);
                        childMeshes.forEach(mesh => {
                            mesh.setEnabled(true); // Display on screen
                            mesh.alwaysSelectAsActiveMesh = true;

                            // Lighting boost for underwater visibility
                            if (mesh.material) {
                                // Agar context me BABYLON namespace global na ho, toh raw object directly use karein
                                mesh.material.ambientColor = mesh.material.ambientColor ? mesh.material.ambientColor.set(1, 1, 1) : mesh.material.diffuseColor;
                            }
                        });

                        // --- (Baaki aapka positioning aur animation start code exact same rahega) ---
                        const startX = (Math.random() * 20) - 10;
                        const startY = (Math.random() * 5) + 1;
                        const startZ = (Math.random() * 10) - 10;

                        rootMesh.position.set(startX, startY, startZ);

                        const scaleVar = Math.random() * 0.2 + 0.5;
                        rootMesh.scaling.set(scaleVar, scaleVar, scaleVar);

                        if (entries.animationGroups && entries.animationGroups.length > 0) {
                            entries.animationGroups.forEach(animGroup => {
                                animGroup.start(true, 1.0);
                            });
                        }

                        const initialTarget = new Vector3(
                            (Math.random() * 30) - 15,
                            (Math.random() * (waterCeiling - 4)) - 2,
                            (Math.random() * 30) - 25
                        );

                        activeFishes.push({
                            rootNode: rootMesh,
                            targetPos: initialTarget,
                            speed: Math.random() + 1.0,
                            animationContainer: entries.animationGroups
                        });
                    }
                }
            }
            console.log(`Successfully spawned active fishes: ${activeFishes.length}`);
        }

        if (chunkIndex < chunks.length) {
            setTimeout(generateChunk, 5);
        } else {
            console.log(`World layout compilation successful! Floating island layered at index.`);

            // 🛠️ NEW: FISH POPULATION SPATTERING PASS
            // Executes immediately once the voxel map arrays finish compiling to scene

            spawnStaticJellyfish();

            spawnFishEcosystem();
        }
    }

    // --- 🛠️ NEW MASTER SKELETAL FISH SPAWNING ALGORITHM ENGINE ---
    generateChunk();
}