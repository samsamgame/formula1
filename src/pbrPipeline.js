export function configureDecoders() {
  if (typeof BABYLON === "undefined") return;
  if (BABYLON.DracoCompression) {
    BABYLON.DracoCompression.Configuration = {
      decoder: {
        wasmUrl: "https://cdn.babylonjs.com/draco_wasm_wrapper_gltf.js",
        wasmBinaryUrl: "https://cdn.babylonjs.com/draco_decoder_gltf.wasm",
        fallbackUrl: "https://cdn.babylonjs.com/draco_decoder_gltf.js"
      }
    };
  }
  if (BABYLON.MeshoptCompression) {
    BABYLON.MeshoptCompression.Configuration = {
      decoder: {
        url: "https://cdn.babylonjs.com/meshopt_decoder.js"
      }
    };
  }
}

export async function setupPhotorealisticEnvironment(scene, camera) {
  // Éclairage IBL HDRI 32-bit (cherche ./assets/hdri/circuit_daylight_4k.env sinon fallback studio/ciel HDR)
  let envLoaded = false;
  try {
    const resp = await fetch("./assets/hdri/circuit_daylight_4k.env", { method: "HEAD" });
    if (resp.ok) {
      const hdrTex = BABYLON.CubeTexture.CreateFromPrefilteredData("./assets/hdri/circuit_daylight_4k.env", scene);
      scene.environmentTexture = hdrTex;
      scene.createDefaultSkybox(hdrTex, true, 1600, 0.15);
      envLoaded = true;
    }
  } catch (_) {
    // Fallback propre ci-dessous
  }

  if (!envLoaded) {
    const envHelper = scene.createDefaultEnvironment({
      createGround: false,
      createSkybox: true,
      skyboxSize: 1800,
      skyboxColor: new BABYLON.Color3(0.42, 0.62, 0.86),
      environmentTexture: "https://assets.babylonjs.com/environments/environmentSpecular.env"
    });
    if (envHelper && envHelper.skyboxMaterial) {
      envHelper.skyboxMaterial.microSurface = 0.85;
    }
  }

  scene.environmentIntensity = 1.15;

  // Lumière directionnelle solaire unique avec ombres douces PCF 2048px
  const sunLight = new BABYLON.DirectionalLight("sunLight", new BABYLON.Vector3(-0.48, -0.82, 0.32), scene);
  sunLight.position = new BABYLON.Vector3(180, 320, -140);
  sunLight.intensity = 2.6;
  sunLight.diffuse = new BABYLON.Color3(1.0, 0.97, 0.92);

  const shadowGen = new BABYLON.ShadowGenerator(2048, sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias = 0.0004;

  // Post-processing ACES Filmic + Bloom subtil + FXAA
  const pipeline = new BABYLON.DefaultRenderingPipeline("f1ACES", true, scene, [camera]);
  pipeline.samples = 2;
  pipeline.fxaaEnabled = true;
  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = 1.08;
  pipeline.imageProcessing.contrast = 1.08;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.88;
  pipeline.bloomWeight = 0.28;
  pipeline.bloomKernel = 48;

  return { sunLight, shadowGen, pipeline };
}

export function createAsphaltPBRMaterial(scene) {
  const size = 512;
  // Albedo canvas avec grain d'asphalte et trajectoire gommée
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext("2d");

  ctx.fillStyle = "#262930";
  ctx.fillRect(0, 0, size, size);

  // Trajectoire idéale gommée au centre
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, "rgba(18,20,24,0.10)");
  grad.addColorStop(0.32, "rgba(12,13,16,0.45)");
  grad.addColorStop(0.50, "rgba(10,11,14,0.58)");
  grad.addColorStop(0.68, "rgba(12,13,16,0.45)");
  grad.addColorStop(1.0, "rgba(18,20,24,0.10)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Micro-granulats minéraux
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 28 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Lignes blanches de bordure de piste
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(14, 0, 8, size);
  ctx.fillRect(size - 22, 0, 8, size);

  const albedoTex = new BABYLON.DynamicTexture("asphaltAlbedo", albedoCanvas, scene, true);
  albedoTex.uScale = 1;
  albedoTex.vScale = 140;
  albedoTex.anisotropicFilteringLevel = 8;

  // Roughness map procédurale
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext("2d");
  rctx.fillStyle = "#a8a8a8";
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const g = 115 + Math.floor(Math.random() * 85);
    rctx.fillStyle = `rgb(${g},${g},${g})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roughTex = new BABYLON.DynamicTexture("asphaltRough", roughCanvas, scene, true);
  roughTex.uScale = 4;
  roughTex.vScale = 140;

  const pbr = new BABYLON.PBRMaterial("asphaltPBR", scene);
  pbr.albedoTexture = albedoTex;
  pbr.metallic = 0.04;
  pbr.roughness = 0.78;
  pbr.metallicTexture = roughTex;
  pbr.useRoughnessFromMetallicTextureGreen = true;
  pbr.environmentIntensity = 0.85;
  return pbr;
}

export function applyTeamPBRToClonedChassis(rootNode, team, scene) {
  const meshes = rootNode.getChildMeshes(false);
  const brakeMeshes = [];
  const wheelMeshes = [];
  let drsFlap = null;

  meshes.forEach((m) => {
    const name = m.name.toLowerCase();
    m.receiveShadows = true;

    if (name.includes("rearwing_drs") || name.includes("drs_flap")) {
      drsFlap = m;
    }
    if (name.includes("wheel_")) {
      wheelMeshes.push(m);
    }

    if (!m.material) return;
    const mat = m.material.clone(`${m.material.name}_${team.code}`);
    m.material = mat;

    if (mat instanceof BABYLON.PBRMaterial) {
      if (name.includes("body_primary") || name.includes("engine_cover") || name.includes("nose") || name.includes("paint")) {
        mat.albedoColor = BABYLON.Color3.FromHexString(team.primary);
        mat.metallic = team.metallic;
        mat.roughness = team.roughness;
        mat.clearCoat.isEnabled = team.clearcoat > 0.05;
        mat.clearCoat.intensity = team.clearcoat;
        mat.clearCoat.roughness = 0.04;
      } else if (name.includes("body_secondary") || name.includes("sidepod")) {
        mat.albedoColor = BABYLON.Color3.FromHexString(team.secondary);
        mat.metallic = team.metallic * 0.8;
        mat.roughness = Math.min(0.9, team.roughness + 0.05);
      } else if (name.includes("wing_endplate") || name.includes("accent")) {
        mat.albedoColor = BABYLON.Color3.FromHexString(team.accent);
        mat.roughness = 0.2;
      } else if (name.includes("carbon") || name.includes("floor") || name.includes("halo")) {
        mat.albedoColor = new BABYLON.Color3(0.08, 0.085, 0.09);
        mat.metallic = 0.16;
        mat.roughness = 0.28;
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.45;
        mat.clearCoat.roughness = 0.18;
      } else if (name.includes("visor") || name.includes("glass")) {
        mat.alpha = 0.72;
        mat.metallic = 0.92;
        mat.roughness = 0.05;
        mat.indexOfRefraction = 1.5;
      } else if (name.includes("brake") || name.includes("disc")) {
        mat.metallic = 0.9;
        mat.roughness = 0.24;
        mat.emissiveColor = new BABYLON.Color3(0, 0, 0);
        brakeMeshes.push(mat);
      } else if (name.includes("rainlight") || name.includes("led")) {
        mat.emissiveColor = new BABYLON.Color3(1.0, 0.05, 0.05);
        mat.emissiveIntensity = 3.2;
      }
    }
  });

  return { brakeMeshes, wheelMeshes, drsFlap };
}
