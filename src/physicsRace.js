import { F1_TEAMS } from "./teams.js";
import { createAsphaltPBRMaterial, applyTeamPBRToClonedChassis } from "./pbrPipeline.js";

const COMPOUND_SPECS = [
  { code: "S", name: "SOFT", grip: 1.18, wearRate: 0.58, color: "#ef4444" },
  { code: "M", name: "MEDIUM", grip: 1.06, wearRate: 0.34, color: "#eab308" },
  { code: "H", name: "HARD", grip: 0.96, wearRate: 0.19, color: "#f8fafc" }
];

export class F1ChampionshipEngine {
  constructor(scene, shadowGen) {
    this.scene = scene;
    this.shadowGen = shadowGen;
    this.cars = [];
    this.playerCar = null;
    this.trackPoints = [];
    this.pitPoints = [];
    this.pitBoxes = [];
    this.startLightBulbs = [];
    this.templateChassis = null;
    this.raceStarted = false;
    this.racePaused = false;
    this.raceFinished = false;
    this.totalLaps = 5;
    this.nextPitCompound = 1; // Medium par défaut

    this._buildGrandPrixCircuit();
  }

  _buildGrandPrixCircuit() {
    // Tracé fermé Grand Prix haute vitesse (14 virages, ligne droite des stands 950m, chicanes, épingle)
    const rawControlPoints = [
      new BABYLON.Vector3(0, 0, -450),
      new BABYLON.Vector3(0, 0, 0),       // Ligne départ/arrivée & Stands
      new BABYLON.Vector3(0, 0, 480),     // Bout ligne droite DRS 1
      new BABYLON.Vector3(65, 0, 620),    // Virage 1 (freinage fort)
      new BABYLON.Vector3(210, 0, 640),   // Virage 2
      new BABYLON.Vector3(310, 4, 520),   // Montée Virage 3
      new BABYLON.Vector3(360, 8, 310),   // Virage 4 rapide
      new BABYLON.Vector3(520, 6, 180),   // Virage 5
      new BABYLON.Vector3(560, 2, -40),   // Ligne droite DRS 2
      new BABYLON.Vector3(470, 0, -240),  // Chicane Virage 7-8
      new BABYLON.Vector3(340, 0, -220),
      new BABYLON.Vector3(290, 0, -390),  // Épingle Virage 10
      new BABYLON.Vector3(170, 0, -520),  // Courbe rapide Virage 12
      new BABYLON.Vector3(45, 0, -540)    // Dernier virage vers ligne droite
    ];

    const catmull = BABYLON.Curve3.CreateCatmullRomSpline(rawControlPoints, 55, true);
    this.trackPoints = catmull.getPoints();
    this.trackLength = this.trackPoints.length;

    // Création du ruban d'asphalte PBR continu (largeur 15m)
    const asphaltMat = createAsphaltPBRMaterial(this.scene);
    const halfWidth = 7.5;
    const leftEdge = [];
    const rightEdge = [];

    for (let i = 0; i < this.trackPoints.length; i++) {
      const curr = this.trackPoints[i];
      const next = this.trackPoints[(i + 1) % this.trackPoints.length];
      const tangent = next.subtract(curr).normalize();
      const right = BABYLON.Vector3.Cross(BABYLON.Vector3.Up(), tangent).normalize();
      leftEdge.push(curr.subtract(right.scale(halfWidth)));
      rightEdge.push(curr.add(right.scale(halfWidth)));
    }

    const trackRibbon = BABYLON.MeshBuilder.CreateRibbon("gpTrackAsphalt", {
      pathArray: [leftEdge, rightEdge],
      closeArray: false,
      closePath: true,
      sideOrientation: BABYLON.Mesh.DOUBLESIDE
    }, this.scene);
    trackRibbon.material = asphaltMat;
    trackRibbon.receiveShadows = true;

    // Sol périphérique circuit (herbe / dégagements)
    const ground = BABYLON.MeshBuilder.CreateGround("circuitTerrain", { width: 2600, height: 2600 }, this.scene);
    ground.position.y = -0.06;
    const groundMat = new BABYLON.PBRMaterial("terrainPBR", this.scene);
    groundMat.albedoColor = new BABYLON.Color3(0.11, 0.16, 0.11);
    groundMat.roughness = 0.92;
    groundMat.metallic = 0.0;
    ground.material = groundMat;
    ground.receiveShadows = true;

    // Voie des stands parallèle à la ligne droite principale (X = -15m, Z de -360 à +360)
    this._buildPitLaneAndGarages(asphaltMat);
  }

  _buildPitLaneAndGarages(asphaltMat) {
    const pitRaw = [
      new BABYLON.Vector3(-4, 0.01, -430),
      new BABYLON.Vector3(-15, 0.01, -340),
      new BABYLON.Vector3(-15, 0.01, 0),
      new BABYLON.Vector3(-15, 0.01, 340),
      new BABYLON.Vector3(-4, 0.01, 440)
    ];
    const pitCurve = BABYLON.Curve3.CreateCatmullRomSpline(pitRaw, 35, false);
    this.pitPoints = pitCurve.getPoints();

    const pLeft = [];
    const pRight = [];
    for (let i = 0; i < this.pitPoints.length; i++) {
      const c = this.pitPoints[i];
      const n = this.pitPoints[Math.min(i + 1, this.pitPoints.length - 1)];
      const t = n.subtract(c);
      if (t.lengthSquared() < 0.0001) continue;
      t.normalize();
      const r = BABYLON.Vector3.Cross(BABYLON.Vector3.Up(), t).normalize();
      pLeft.push(c.subtract(r.scale(3.6)));
      pRight.push(c.add(r.scale(3.6)));
    }

    const pitRibbon = BABYLON.MeshBuilder.CreateRibbon("pitLaneAsphalt", {
      pathArray: [pLeft, pRight],
      sideOrientation: BABYLON.Mesh.DOUBLESIDE
    }, this.scene);
    pitRibbon.material = asphaltMat;
    pitRibbon.receiveShadows = true;

    // 11 Emplacements de stands numérotés (1 par écurie) le long de X = -19.5m
    this.pitBoxes = [];
    F1_TEAMS.forEach((team, idx) => {
      const zPos = -240 + idx * 46;
      const boxPos = new BABYLON.Vector3(-15, 0.03, zPos);

      // Marquage au sol lumineux du box d'arrêt
      const pad = BABYLON.MeshBuilder.CreateGround(`pitPad_${team.code}`, { width: 4.2, height: 8.5 }, this.scene);
      pad.position = boxPos;
      const padMat = new BABYLON.PBRMaterial(`pitPadMat_${team.code}`, this.scene);
      padMat.albedoColor = BABYLON.Color3.FromHexString(team.primary);
      padMat.emissiveColor = BABYLON.Color3.FromHexString(team.primary).scale(0.35);
      padMat.roughness = 0.4;
      pad.material = padMat;

      this.pitBoxes.push({ teamId: team.id, boxIndex: idx + 1, position: boxPos });
    });
  }

  async tryLoadDefaultAssets() {
    // Charge gp_circuit_main.glb et pit_complex.glb si présents dans ./assets/models/track/
    for (const trackFile of ["gp_circuit_main.glb", "pit_complex.glb"]) {
      const url = `./assets/models/track/${trackFile}`;
      try {
        const res = await fetch(url, { method: "HEAD" });
        if (res.ok) {
          const imported = await BABYLON.SceneLoader.ImportMeshAsync("", "./assets/models/track/", trackFile, this.scene);
          imported.meshes.forEach((m) => {
            m.receiveShadows = true;
            this.shadowGen.addShadowCaster(m);
          });
        }
      } catch (_) {}
    }

    // Charge f1_2026_chassis.glb si présent dans ./assets/models/cars/
    const carUrl = "./assets/models/cars/f1_2026_chassis.glb";
    try {
      const res = await fetch(carUrl, { method: "HEAD" });
      if (res.ok) {
        const container = await BABYLON.SceneLoader.LoadAssetContainerAsync("./assets/models/cars/", "f1_2026_chassis.glb", this.scene);
        this.templateChassis = container;
        return { loaded: true, source: carUrl };
      }
    } catch (_) {}

    return { loaded: false, source: null };
  }

  async loadChassisFromUserFile(file) {
    const blobUrl = URL.createObjectURL(file);
    const container = await BABYLON.SceneLoader.LoadAssetContainerAsync("", blobUrl, this.scene, null, ".glb");
    this.templateChassis = container;
    if (this.cars.length > 0) {
      this.cars.forEach((car) => this._attachChassisToCar(car));
    }
    return file.name;
  }

  _attachChassisToCar(car) {
    // Nettoie l'ancien visuel éventuel
    car.root.getChildren().forEach((c) => c.dispose());

    if (this.templateChassis) {
      const inst = this.templateChassis.instantiateModelsToScene((name) => `${name}_${car.team.code}`, false);
      const modelRoot = inst.rootNodes[0];
      modelRoot.parent = car.root;
      modelRoot.position = BABYLON.Vector3.Zero();
      modelRoot.getChildMeshes(false).forEach((m) => {
        this.shadowGen.addShadowCaster(m);
      });
      const pbrHooks = applyTeamPBRToClonedChassis(modelRoot, car.team, this.scene);
      car.brakeMeshes = pbrHooks.brakeMeshes;
      car.wheelMeshes = pbrHooks.wheelMeshes;
      car.drsFlap = pbrHooks.drsFlap;
      car.hasHighPolyMesh = true;
    } else {
      // Aucun cube/cylindre : simple anneau télémétrique au sol tant que le .glb n'est pas importé
      const ring = BABYLON.MeshBuilder.CreateTorus(`holoRing_${car.team.code}`, {
        diameter: 3.4,
        thickness: 0.14,
        tessellation: 48
      }, this.scene);
      ring.parent = car.root;
      ring.position.y = 0.08;
      const mat = new BABYLON.PBRMaterial(`holoMat_${car.team.code}`, this.scene);
      mat.albedoColor = BABYLON.Color3.FromHexString(car.team.primary);
      mat.emissiveColor = BABYLON.Color3.FromHexString(car.team.primary);
      mat.emissiveIntensity = 1.6;
      ring.material = mat;
      car.hasHighPolyMesh = false;
    }
  }

  spawnGrid(playerTeamId, totalLaps) {
    this.totalLaps = totalLaps;
    this.raceFinished = false;
    this.racePaused = false;
    this.raceStarted = false;
    this.playerResult = null;
    this.cars.forEach((c) => c.root.dispose());
    this.cars = [];

    // Place les 10 adversaires IA (P1 à P10) et le joueur (P11) sur la grille de départ
    const aiTeams = F1_TEAMS.filter((t) => t.id !== playerTeamId);
    const chosenPlayerTeam = F1_TEAMS.find((t) => t.id === playerTeamId) || F1_TEAMS[0];
    const gridOrder = [...aiTeams, chosenPlayerTeam];

    // Trouve l'index spline proche de la ligne de départ (Z = 0)
    let startSplineIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.trackPoints.length; i++) {
      const d = BABYLON.Vector3.DistanceSquared(this.trackPoints[i], new BABYLON.Vector3(0, 0, -20));
      if (d < bestDist) {
        bestDist = d;
        startSplineIdx = i;
      }
    }

    gridOrder.forEach((team, gridIdx) => {
      const isPlayer = team.id === chosenPlayerTeam.id;
      const root = new BABYLON.TransformNode(`F1_${team.code}`, this.scene);

      // Décalage en quinconce sur la grille (8m entre chaque rangée)
      const slotOffset = (gridOrder.length - 1 - gridIdx) * 4;
      const idx = (startSplineIdx - slotOffset + this.trackLength) % this.trackLength;
      const nextIdx = (idx + 1) % this.trackLength;
      const pos = this.trackPoints[idx].clone();
      const tangent = this.trackPoints[nextIdx].subtract(pos).normalize();
      const right = BABYLON.Vector3.Cross(BABYLON.Vector3.Up(), tangent).normalize();
      const lateralGrid = (gridIdx % 2 === 0 ? -1.9 : 1.9);

      root.position = pos.add(right.scale(lateralGrid));
      root.rotation.y = Math.atan2(tangent.x, tangent.z);

      const car = {
        team,
        isPlayer,
        root,
        speedMs: 0,
        heading: root.rotation.y,
        steer: 0,
        throttle: 0,
        brake: 0,
        drsAvailable: false,
        drsActive: false,
        ersCharge: 100,
        ersDeploying: false,
        compoundIdx: isPlayer ? 1 : (gridIdx % 3),
        tireWear: 100,
        lap: 1,
        splineIdx: idx,
        totalProgress: -slotOffset / this.trackLength,
        pitRequested: false,
        inPitLane: false,
        pitTimer: 0,
        aiLateral: (Math.random() - 0.5) * 3.2,
        aiLaneTimer: 2 + Math.random() * 3,
        brakeMeshes: [],
        wheelMeshes: [],
        drsFlap: null,
        hasHighPolyMesh: false
      };

      this._attachChassisToCar(car);
      this.cars.push(car);
      if (isPlayer) this.playerCar = car;
    });
  }

  update(dt) {
    if (!this.raceStarted || this.racePaused || this.raceFinished || this.cars.length === 0) return;

    for (const car of this.cars) {
      if (!car.isPlayer) {
        this._updateAIDriver(car, dt);
      }
      this._stepCarPhysics(car, dt);
    }
  }

  _updateAIDriver(car, dt) {
    // Stratégie arrêt aux stands IA si usure < 24%
    if (car.tireWear < 24 && !car.inPitLane) {
      car.pitRequested = true;
    }

    car.aiLaneTimer -= dt;
    if (car.aiLaneTimer <= 0) {
      car.aiLateral = (Math.random() - 0.5) * 4.4;
      car.aiLaneTimer = 2.2 + Math.random() * 3.5;
    }

    // Cible sur la trajectoire ou voie des stands
    let targetPos;
    if (car.inPitLane) {
      const box = this.pitBoxes.find((b) => b.teamId === car.team.id) || this.pitBoxes[0];
      if (car.tireWear < 95) {
        targetPos = box.position;
      } else {
        targetPos = new BABYLON.Vector3(-4, 0, 440);
      }
    } else {
      const lookAhead = 14;
      const targetIdx = (car.splineIdx + lookAhead) % this.trackLength;
      const nextIdx = (targetIdx + 1) % this.trackLength;
      const basePt = this.trackPoints[targetIdx];
      const tang = this.trackPoints[nextIdx].subtract(basePt).normalize();
      const right = BABYLON.Vector3.Cross(BABYLON.Vector3.Up(), tang).normalize();
      targetPos = basePt.add(right.scale(car.aiLateral));
    }

    const toTarget = targetPos.subtract(car.root.position);
    const desiredHeading = Math.atan2(toTarget.x, toTarget.z);
    let angleDiff = desiredHeading - car.heading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    car.steer = Math.max(-1, Math.min(1, angleDiff * 2.6));

    // Anticipation virage pour freinage réaliste
    const farIdx = (car.splineIdx + 28) % this.trackLength;
    const nearIdx = (car.splineIdx + 8) % this.trackLength;
    const d1 = this.trackPoints[nearIdx].subtract(car.root.position).normalize();
    const d2 = this.trackPoints[farIdx].subtract(this.trackPoints[nearIdx]).normalize();
    const sharpness = 1 - Math.max(0, BABYLON.Vector3.Dot(d1, d2));

    const speedKmh = car.speedMs * 3.6;
    let targetSpeed = (348 - sharpness * 245) * car.team.aiSkill;
    if (car.inPitLane) targetSpeed = 78;

    if (speedKmh > targetSpeed + 6) {
      car.throttle = 0;
      car.brake = Math.min(1, (speedKmh - targetSpeed) / 65);
    } else {
      car.throttle = 1;
      car.brake = 0;
    }

    car.drsActive = car.drsAvailable && sharpness < 0.04;
    car.ersDeploying = sharpness < 0.04 && car.ersCharge > 40;
  }

  _stepCarPhysics(car, dt) {
    const comp = COMPOUND_SPECS[car.compoundIdx];
    const wearGrip = 0.72 + 0.28 * (car.tireWear / 100);
    let totalGrip = comp.grip * wearGrip * car.team.downforce;
    car.offTrack = false;

    const nearestTrackPoint = this.trackPoints[car.splineIdx];
    if (nearestTrackPoint && !car.inPitLane) {
      const lateralDistance = BABYLON.Vector3.Distance(car.root.position, nearestTrackPoint);
      car.offTrack = lateralDistance > 10.5;
      if (car.offTrack) totalGrip *= 0.48;
    }

    // Zone DRS : lignes droites principales
    const z = car.root.position.z;
    const x = car.root.position.x;
    car.drsAvailable = !car.inPitLane && ((Math.abs(x) < 12 && z > -180 && z < 430) || (x > 460 && z > -180 && z < 150));
    if (!car.drsAvailable || car.brake > 0.1) car.drsActive = false;

    // Entrée / Sortie voie des stands
    if (car.pitRequested && !car.inPitLane && Math.abs(x) < 11 && z > -450 && z < -320) {
      car.inPitLane = true;
    }
    if (car.inPitLane && z > 430) {
      car.inPitLane = false;
      car.pitRequested = false;
    }

    // ERS
    if (car.ersDeploying && car.ersCharge > 1 && car.throttle > 0.4) {
      car.ersCharge = Math.max(0, car.ersCharge - 13 * dt);
    } else {
      car.ersDeploying = false;
      if (car.brake > 0.15) car.ersCharge = Math.min(100, car.ersCharge + 9 * dt);
    }

    // Accélération, traînée aéro et freinage
    const maxV = (car.team.topSpeedKmh / 3.6) * (car.drsActive ? 1.055 : 1.0) * (car.ersDeploying ? 1.04 : 1.0);
    const accel = 24.5 * car.throttle * (car.ersDeploying ? 1.15 : 1.0);
    const braking = 44.0 * car.brake;
    const drag = 0.0022 * car.speedMs * car.speedMs * (car.drsActive ? 0.85 : 1.0);

    car.speedMs += (accel - braking - drag) * dt;
    car.speedMs = Math.max(0, Math.min(maxV, car.speedMs));

    // Limiteur stands 80 km/h
    if (car.inPitLane) {
      const box = this.pitBoxes.find((b) => b.teamId === car.team.id) || this.pitBoxes[0];
      const distToBox = BABYLON.Vector3.Distance(car.root.position, box.position);
      if (distToBox < 5.5 && car.tireWear < 95) {
        car.speedMs = 0;
        car.pitTimer += dt;
        if (car.pitTimer >= 2.35) {
          car.pitTimer = 0;
          car.compoundIdx = car.isPlayer ? this.nextPitCompound : 2;
          car.tireWear = 100;
          car.ersCharge = Math.min(100, car.ersCharge + 35);
          car.pitRequested = false;
        }
      } else {
        car.speedMs = Math.min(car.speedMs, 80 / 3.6);
      }
    }

    // Direction et déplacement
    const speedFactor = Math.min(1, car.speedMs / 12);
    const highSpeedDamp = Math.max(0.32, 1 - (car.speedMs * 3.6) / 440);
    car.heading += car.steer * 1.95 * speedFactor * highSpeedDamp * totalGrip * dt;

    const forward = new BABYLON.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    car.root.position.addInPlace(forward.scale(car.speedMs * dt));
    car.root.rotation.y = car.heading;

    // Usure pneus
    if (car.speedMs > 12) {
      const load = 0.35 + Math.abs(car.steer) * (car.speedMs / 55);
      car.tireWear = Math.max(6, car.tireWear - comp.wearRate * load * dt);
    }

    // Animations maillage .glb (roues, volet DRS, disques freins)
    if (car.drsFlap) {
      const targetRot = car.drsActive ? -0.45 : 0;
      car.drsFlap.rotation.x += (targetRot - car.drsFlap.rotation.x) * Math.min(1, dt * 10);
    }
    car.wheelMeshes.forEach((w) => {
      w.rotation.x += (car.speedMs / 0.33) * dt;
    });
    const glow = Math.min(1, car.brake * (car.speedMs / 50));
    car.brakeMeshes.forEach((bMat) => {
      bMat.emissiveColor.set(glow * 1.0, glow * 0.22, 0.02);
    });

    // Suivi progression spline & tours
    this._updateSplineProgress(car);
  }

  _updateSplineProgress(car) {
    let bestIdx = car.splineIdx;
    let bestD = Infinity;
    for (let offset = -12; offset <= 18; offset++) {
      const idx = (car.splineIdx + offset + this.trackLength) % this.trackLength;
      const d = BABYLON.Vector3.DistanceSquared(car.root.position, this.trackPoints[idx]);
      if (d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    }
    // Détection franchissement ligne départ/arrivée
    if (car.splineIdx > this.trackLength * 0.85 && bestIdx < this.trackLength * 0.15) {
      car.lap += 1;
      if (car.isPlayer && car.lap > this.totalLaps && !this.raceFinished) {
        this.raceFinished = true;
        const position = this.getStandings().findIndex((c) => c.isPlayer) + 1;
        this.playerResult = { position, laps: this.totalLaps };
      }
    }
    car.splineIdx = bestIdx;
    car.totalProgress = (car.lap - 1) + bestIdx / this.trackLength;
  }

  getStandings() {
    return [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  }
}
