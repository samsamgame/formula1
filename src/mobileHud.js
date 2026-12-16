import { F1_TEAMS } from "./teams.js";

export class MobileRaceUI {
  constructor(engine, audio, onStartCallback) {
    this.engine = engine;
    this.audio = audio;
    this.onStartCallback = onStartCallback;
    this.cameraMode = 0; // 0: Chase, 1: T-Cam Onboard, 2: Hélicoptère
    this._finishOverlayShown = false;
    this._offTrackWarningUntil = 0;

    this._populateTeamSelector();
    this._bindEvents();
  }

  _populateTeamSelector() {
    const sel = document.getElementById("teamSelect");
    F1_TEAMS.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = `${t.code} — ${t.name} (Box #${String(t.pitBox).padStart(2, "0")})`;
      sel.appendChild(opt);
    });
  }

  setGlbStatus(text) {
    const el = document.getElementById("glbStatusText");
    if (el) el.innerHTML = text;
  }

  _bindEvents() {
    const handleFileUpload = async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      this.setGlbStatus(`Chargement PBR haute densité de <b>${file.name}</b>...`);
      const loadedName = await this.engine.loadChassisFromUserFile(file);
      this.setGlbStatus(`✅ Châssis actif : <b>${loadedName}</b> (Clearcoat PBR appliqué aux 11 écuries)`);
      this.showBanner(`MODÈLE .GLB CHARGÉ : ${loadedName.toUpperCase()}`);
    };

    document.getElementById("glbFileInput").addEventListener("change", handleFileUpload);
    document.getElementById("glbFileInputHud").addEventListener("change", handleFileUpload);

    document.getElementById("btnStartRace").addEventListener("click", () => {
      this.audio.unlockAndStart();
      const teamId = document.getElementById("teamSelect").value;
      const laps = parseInt(document.getElementById("lapsSelect").value, 10) || 5;
      document.getElementById("startOverlay").classList.add("hidden");
      document.getElementById("hudLayer").classList.remove("hidden");
      this.onStartCallback(teamId, laps);
      this.runStartLightsSequence();
    });

    // Direction analogique au pouce gauche
    const steerZone = document.getElementById("steerZone");
    const steerKnob = document.getElementById("steerKnob");
    let activeTouchId = null;
    let originX = 0;

    steerZone.addEventListener("pointerdown", (e) => {
      this.audio.unlockAndStart();
      activeTouchId = e.pointerId;
      originX = e.clientX;
      steerZone.setPointerCapture(e.pointerId);
    });

    steerZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== activeTouchId || !this.engine.playerCar) return;
      const dx = Math.max(-52, Math.min(52, e.clientX - originX));
      steerKnob.style.transform = `translateX(${dx}px)`;
      this.engine.playerCar.steer = dx / 52;
    });

    const resetSteer = (e) => {
      if (e.pointerId !== activeTouchId) return;
      activeTouchId = null;
      steerKnob.style.transform = "translateX(0px)";
      if (this.engine.playerCar) this.engine.playerCar.steer = 0;
    };
    steerZone.addEventListener("pointerup", resetSteer);
    steerZone.addEventListener("pointercancel", resetSteer);

    // Pédales Gaz & Frein
    const bindHold = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlockAndStart();
        el.classList.add("pressed");
        onDown();
      });
      const release = () => {
        el.classList.remove("pressed");
        onUp();
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("pointerleave", release);
    };

    bindHold("btnThrottle", () => { if (this.engine.playerCar) this.engine.playerCar.throttle = 1; },
                            () => { if (this.engine.playerCar) this.engine.playerCar.throttle = 0; });
    bindHold("btnBrake", () => { if (this.engine.playerCar) this.engine.playerCar.brake = 1; },
                         () => { if (this.engine.playerCar) this.engine.playerCar.brake = 0; });

    // DRS & ERS
    document.getElementById("btnDrs").addEventListener("click", () => {
      const car = this.engine.playerCar;
      if (car && car.drsAvailable) car.drsActive = !car.drsActive;
    });

    const ersBtn = document.getElementById("btnErs");
    bindHold("btnErs", () => { if (this.engine.playerCar) { this.engine.playerCar.ersDeploying = true; ersBtn.classList.add("active"); } },
                       () => { if (this.engine.playerCar) { this.engine.playerCar.ersDeploying = false; ersBtn.classList.remove("active"); } });

    // Stands & Choix gommes
    const pitBtn = document.getElementById("btnPitRequest");
    pitBtn.addEventListener("click", () => {
      const car = this.engine.playerCar;
      if (!car) return;
      car.pitRequested = !car.pitRequested;
      pitBtn.classList.toggle("active", car.pitRequested);
      if (car.pitRequested) {
        this.showBanner(`BOX DEMANDÉ — ARRÊT AU STAND #${String(car.team.pitBox).padStart(2, "0")}`);
      }
    });

    document.querySelectorAll(".comp-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".comp-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.engine.nextPitCompound = parseInt(btn.dataset.comp, 10);
      });
    });

    // Caméra
    document.getElementById("btnCam").addEventListener("click", () => {
      this.cameraMode = (this.cameraMode + 1) % 3;
    });

    document.getElementById("btnPause").addEventListener("click", () => {
      this.engine.racePaused = !this.engine.racePaused;
      const btn = document.getElementById("btnPause");
      btn.textContent = this.engine.racePaused ? "▶ REPRENDRE" : "⏸ PAUSE";
      btn.classList.toggle("active", this.engine.racePaused);
      this.showBanner(this.engine.racePaused ? "COURSE EN PAUSE" : "REPRISE");
    });

    document.getElementById("btnRestartRace").addEventListener("click", () => {
      const teamId = document.getElementById("teamSelect").value;
      const laps = parseInt(document.getElementById("lapsSelect").value, 10) || 5;
      document.getElementById("finishOverlay").classList.add("hidden");
      document.getElementById("startLights").classList.remove("hidden");
      this._finishOverlayShown = false;
      this.onStartCallback(teamId, laps);
      this.runStartLightsSequence();
    });

    // Clavier desktop optionnel pour tests rapides
    window.addEventListener("keydown", (e) => {
      const car = this.engine.playerCar;
      if (!car) return;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") car.throttle = 1;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") car.brake = 1;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") car.steer = -1;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") car.steer = 1;
      if (e.key === "e") car.ersDeploying = true;
      if (e.key === "r" && car.drsAvailable) car.drsActive = !car.drsActive;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      if (e.key === " " && !e.repeat) document.getElementById("btnPause").click();
    });
    window.addEventListener("keyup", (e) => {
      const car = this.engine.playerCar;
      if (!car) return;
      if (e.key === "ArrowUp" || e.key === "w") car.throttle = 0;
      if (e.key === "ArrowDown" || e.key === "s") car.brake = 0;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "ArrowRight" || e.key === "d") car.steer = 0;
      if (e.key === "e") car.ersDeploying = false;
    });
  }

  runStartLightsSequence() {
    const bulbs = document.querySelectorAll("#startLights .light-bulb");
    bulbs.forEach((b) => b.classList.remove("red", "green"));
    this.engine.raceStarted = false;

    bulbs.forEach((bulb, idx) => {
      setTimeout(() => {
        bulb.classList.add("red");
      }, (idx + 1) * 750);
    });

    setTimeout(() => {
      bulbs.forEach((b) => {
        b.classList.remove("red");
        b.classList.add("green");
      });
      this.engine.raceStarted = true;
      this.showBanner("LIGHTS OUT AND AWAY WE GO!");
      setTimeout(() => {
        document.getElementById("startLights").classList.add("hidden");
      }, 1600);
    }, 5 * 750 + 700 + Math.random() * 600);
  }

  showBanner(text) {
    const banner = document.getElementById("raceBanner");
    banner.textContent = text;
    banner.classList.remove("hidden");
    clearTimeout(this._bannerTimeout);
    this._bannerTimeout = setTimeout(() => banner.classList.add("hidden"), 2800);
  }

  updateHUD() {
    const car = this.engine.playerCar;
    if (!car) return;

    if (car.offTrack && performance.now() > this._offTrackWarningUntil) {
      this.showBanner("LIMITES DE PISTE — ADHÉRENCE RÉDUITE");
      this._offTrackWarningUntil = performance.now() + 2200;
    }

    if (this.engine.raceFinished && !this._finishOverlayShown) {
      const result = this.engine.playerResult;
      if (result) {
        document.getElementById("finishTitle").textContent =
          result.position === 1 ? "VICTOIRE !" : `P${result.position} à l'arrivée`;
        document.getElementById("finishResult").textContent =
          `Vous avez terminé le Grand Prix en position ${result.position} sur 11.`;
        document.getElementById("finishOverlay").classList.remove("hidden");
        this._finishOverlayShown = true;
      }
    }

    const speedKmh = Math.round(car.speedMs * 3.6);
    const gear = speedKmh < 5 ? "N" : Math.min(8, Math.floor(speedKmh / 43) + 1);
    document.getElementById("hudSpeed").textContent = String(speedKmh).padStart(3, "0");
    document.getElementById("hudGear").textContent = gear;
    document.getElementById("ersFill").style.width = `${car.ersCharge}%`;
    document.getElementById("tireFill").style.width = `${car.tireWear}%`;
    document.getElementById("tireTag").textContent = ["S", "M", "H"][car.compoundIdx];

    const drsBtn = document.getElementById("btnDrs");
    drsBtn.classList.toggle("ready", car.drsAvailable);
    drsBtn.classList.toggle("active", car.drsActive);

    const standings = this.engine.getStandings();
    const playerPos = standings.findIndex((c) => c.isPlayer) + 1;
    const displayLap = Math.min(car.lap, this.engine.totalLaps);
    document.getElementById("hudPos").textContent = `P${playerPos}/11`;
    document.getElementById("hudLap").textContent = `TOUR ${displayLap}/${this.engine.totalLaps}`;
    const sector = Math.min(3, Math.floor((car.splineIdx / this.engine.trackLength) * 3) + 1);
    document.getElementById("hudSector").textContent = `S${sector}`;

    const lb = document.getElementById("miniLeaderboard");
    lb.innerHTML = standings.slice(0, 6).map((c, idx) => `
      <div class="lb-row ${c.isPlayer ? "player" : ""}">
        <span><i class="lb-swatch" style="background:${c.team.primary}"></i>${idx + 1}. ${c.team.code}</span>
        <span>${c.inPitLane ? "PIT" : "L" + Math.min(c.lap, this.engine.totalLaps)}</span>
      </div>
    `).join("");

    this.audio.updateFromSpeed(speedKmh, car.throttle);
  }
}
