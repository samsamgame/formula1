import { configureDecoders, setupPhotorealisticEnvironment } from "./pbrPipeline.js";
import { F1ChampionshipEngine } from "./physicsRace.js";
import { V6HybridAudioEngine } from "./audioV6.js";
import { MobileRaceUI } from "./mobileHud.js";

async function bootstrap() {
  if (typeof BABYLON === "undefined") {
    const startButton = document.getElementById("btnStartRace");
    const status = document.getElementById("glbStatusText");
    if (startButton) {
      startButton.disabled = true;
      startButton.textContent = "MOTEUR 3D INDISPONIBLE";
    }
    if (status) {
      status.innerHTML = "Impossible de charger Babylon.js. Vérifiez votre connexion réseau puis rechargez la page.";
    }
    return;
  }

  configureDecoders();

  const canvas = document.getElementById("renderCanvas");
  // Détection WebGPU avec bascule automatique WebGL2 haute performance sur smartphone
  let engine;
  if (navigator.gpu && await BABYLON.WebGPUEngine.IsSupportedAsync()) {
    engine = new BABYLON.WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: true });
    await engine.initAsync();
  } else {
    engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true, adaptToDeviceRatio: true });
  }
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));

  const scene = new BABYLON.Scene(engine);
  const camera = new BABYLON.FreeCamera("f1ChaseCam", new BABYLON.Vector3(0, 3.2, -10), scene);
  camera.minZ = 0.2;
  camera.maxZ = 2500;

  const { shadowGen } = await setupPhotorealisticEnvironment(scene, camera);
  const f1Engine = new F1ChampionshipEngine(scene, shadowGen);
  const audio = new V6HybridAudioEngine();

  const ui = new MobileRaceUI(f1Engine, audio, (teamId, laps) => {
    f1Engine.spawnGrid(teamId, laps);
  });

  const assetStatus = await f1Engine.tryLoadDefaultAssets();
  if (assetStatus.loaded) {
    ui.setGlbStatus(`✅ Châssis haute densité chargé : <code>${assetStatus.source}</code>`);
  } else {
    ui.setGlbStatus(
      `Prêt pour maillage fin : déposez <code>f1_2026_chassis.glb</code> dans <code>assets/models/cars/</code> ou importez-le ci-dessous.`
    );
  }

  // Pré-affiche la grille au démarrage
  f1Engine.spawnGrid("apx", 5);

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    f1Engine.update(dt);
    ui.updateHUD();

    // Suivi caméra dynamique (Chase / T-Cam Onboard / Vue Hélico)
    const car = f1Engine.playerCar;
    if (car) {
      const forward = new BABYLON.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
      let camOffset, lookOffset;
      if (ui.cameraMode === 0) {
        camOffset = forward.scale(-6.8).add(new BABYLON.Vector3(0, 2.35, 0));
        lookOffset = forward.scale(14).add(new BABYLON.Vector3(0, 0.9, 0));
      } else if (ui.cameraMode === 1) {
        camOffset = forward.scale(-0.45).add(new BABYLON.Vector3(0, 1.18, 0));
        lookOffset = forward.scale(22).add(new BABYLON.Vector3(0, 0.95, 0));
      } else {
        camOffset = forward.scale(-16).add(new BABYLON.Vector3(0, 9.5, 0));
        lookOffset = forward.scale(18);
      }
      const targetCamPos = car.root.position.add(camOffset);
      camera.position = BABYLON.Vector3.Lerp(camera.position, targetCamPos, Math.min(1, dt * 14));
      camera.setTarget(car.root.position.add(lookOffset));
    }
  });

  engine.runRenderLoop(() => scene.render());
  window.addEventListener("resize", () => engine.resize());
}

bootstrap();
