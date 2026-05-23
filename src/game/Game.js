import * as THREE from 'three';
import { GameMap } from './Map.js';
import { Player } from './Player.js';
import { BotManager } from './Bots.js';
import { NetworkManager } from './NetworkManager.js';
import { GameUI } from './UI.js';
import { audio } from './Audio.js';

export class Game {
  constructor() {
    this.container = document.getElementById('game-container');
    this.canvas = document.getElementById('game-canvas');
    this.clock = new THREE.Clock();

    // Match variables
    this.scores = { attackers: 0, defenders: 0 };
    this.playerTeam = 'attackers'; // Player plants, bots defuse
    this.roundPhase = 'buy'; // 'buy', 'combat', 'post_round'
    this.phaseTimeRemaining = 30; // 30s buy phase
    this.totalCombatTime = 100; // 100s round time
    this.totalPostRoundTime = 6; // 6s scoreboard screen
    this.timerInterval = null;

    // Spike status
    this.spikePlanted = false;
    this.spikePosition = new THREE.Vector3();
    this.spikeDefuseProgress = 0;
    this.spikeDefuser = null; // reference to Bot currently defusing
    this.spikeTimeRemaining = 45; // 45 seconds to explosion
    this.spikeExploded = false;
    this.spikeDefused = false;
    this.spikeMesh = null;
    this.spikeLight = null;
    this.spikeBeepTimer = 0;

    // 3D Scene setup
    this.setupThree();

    // Managers instantiation
    this.map = new GameMap(this.scene);
    this.player = new Player(this.scene, this.camera, this.map);
    
    // Ağ Yöneticisi (Multiplayer)
    this.networkManager = new NetworkManager(this.scene, this.ui, this.player.weapons);
    this.networkManager.connect((id) => {
      console.log('Bağlanıldı, ID:', id);
    });
    
    // Eski bot yöneticisini pasifleştiriyoruz, ancak değişken kalabilir
    // this.botManager = new BotManager(this.scene, this.map);
    
    // UI Manager, mapping shop button clicks to this.handleBuyItem
    this.ui = new GameUI((itemKey) => this.handleBuyItem(itemKey));

    // Buy phase barrier meshes (glowing red wireframe walls blocking sites A and B)
    this.buyBarriers = [];
    this.createBuyBarriers();

    // Event Bindings
    this.setupEvents();

    // Initialize round variables
    this.resetRound();
  }

  setupThree() {
    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0f14); // Very dark cyber grid blue
    this.scene.fog = new THREE.FogExp2(0x0a0f14, 0.015);

    // Camera
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.scene.add(this.camera);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Ambient light
    const ambientLight = new THREE.AmbientLight(0x7ba1c7, 0.5);
    this.scene.add(ambientLight);

    // Sun directional light (casting soft shadows)
    const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
    sunLight.position.set(20, 40, 20);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 100;
    const d = 50;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.scene.add(sunLight);

    // Cyber aesthetic point lights at Site A and B
    const lightA = new THREE.PointLight(0xff4655, 3, 15);
    lightA.position.set(-25, 3, -15);
    this.scene.add(lightA);

    const lightB = new THREE.PointLight(0x00e1ff, 3, 15);
    lightB.position.set(25, 3, -15);
    this.scene.add(lightB);
  }

  createBuyBarriers() {
    // Generate barriers blocking spawn exit to A and B during buy phase
    const barrierGeo = new THREE.BoxGeometry(40, 10, 2);
    const barrierMat = new THREE.MeshBasicMaterial({
      color: 0xff4655,
      transparent: true,
      opacity: 0.35,
      wireframe: true,
      side: THREE.DoubleSide
    });

    // Left barrier (leads to Site A side)
    const barrier1 = new THREE.Mesh(barrierGeo, barrierMat);
    barrier1.position.set(-15, 5, 10);
    this.scene.add(barrier1);

    // Right barrier (leads to Site B side)
    const barrier2 = new THREE.Mesh(barrierGeo, barrierMat);
    barrier2.position.set(15, 5, 10);
    this.scene.add(barrier2);

    this.buyBarriers.push(barrier1, barrier2);

    // Add Box3 colliders to map physics list during buy phase
    barrier1.geometry.computeBoundingBox();
    const box1 = new THREE.Box3().setFromObject(barrier1);
    
    barrier2.geometry.computeBoundingBox();
    const box2 = new THREE.Box3().setFromObject(barrier2);

    this.map.colliders.push(box1, box2);
    this.buyBarrierBoxes = [box1, box2];
  }

  removeBuyBarriers() {
    this.buyBarriers.forEach(b => this.scene.remove(b));
    this.buyBarriers = [];

    // Remove Box3 colliders from map physics
    if (this.buyBarrierBoxes) {
      this.buyBarrierBoxes.forEach(box => {
        const index = this.map.colliders.indexOf(box);
        if (index !== -1) {
          this.map.colliders.splice(index, 1);
        }
      });
      this.buyBarrierBoxes = [];
    }
  }

  setupEvents() {
    // Resize
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Pointer Lock change listener
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === document.body) {
        this.ui.hideInstructions();
        audio.resume();
      } else {
        // If buy menu is open, don't show full instructions overlay, just let user look
        if (this.roundPhase === 'buy' && this.player.keys.b) {
          // keep cursor unlocked for Buy Menu
        } else {
          this.ui.showInstructions();
        }
      }
    });

    // Handle ESC / Focus lock clicks
    const startBtn = document.getElementById('instructions');
    startBtn.addEventListener('click', () => {
      document.body.requestPointerLock();
    });

    // Key B triggers Buy Menu toggle
    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB') {
        if (this.roundPhase === 'buy') {
          const show = this.ui.buyMenu.classList.contains('hidden');
          
          if (show) {
            // Unlock pointer for buy menu interactions
            document.exitPointerLock();
            this.player.keys.b = true;
            this.ui.toggleBuyMenu(true, this.player.cash, {
              classic: this.player.weapons.weapons.classic.owned,
              vandal: this.player.weapons.weapons.vandal.owned,
              shieldFull: this.player.shield >= 50
            }, this.player.abilities);
          } else {
            // Re-lock pointer when shop closes
            document.body.requestPointerLock();
            this.player.keys.b = false;
            this.ui.toggleBuyMenu(false);
          }
        }
      }
    });
  }

  start() {
    this.clock.getDelta(); // reset clock
    this.animate();
    
    // Start countdown clock
    this.startRoundTimer();
  }

  startRoundTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      if (this.roundPhase === 'post_round') return;

      this.phaseTimeRemaining--;

      // Check timers expiration
      if (this.roundPhase === 'buy' && this.phaseTimeRemaining <= 0) {
        this.startCombatPhase();
      } 
      else if (this.roundPhase === 'combat') {
        if (this.spikePlanted) {
          // Timer does not expire round if spike is planted, combat phase timer is overridden
          this.phaseTimeRemaining = Math.max(0, this.phaseTimeRemaining);
        } else if (this.phaseTimeRemaining <= 0) {
          this.endRound(false, 'ZAMAN TÜKENDİ (Savunmacılar kazandı)');
        }
      }
    }, 1000);
  }

  resetRound() {
    const isAttacker = this.playerTeam === 'attackers';
    
    // Reset player position and health
    this.player.reset(isAttacker);

    // Close overlays
    this.ui.hideRoundEnd();
    this.ui.toggleBuyMenu(false);
    this.ui.hideAlertBanner();
    this.ui.hideSpikeProgressBar();

    // Update network position
    if (this.networkManager) {
      this.networkManager.sendMovement(
        this.player.camera.position.x,
        this.player.camera.position.y - this.networkManager.playerHeightOffset, // kamera yüksekliğini hesaba kat
        this.player.camera.position.z,
        this.player.cameraRotationY
      );
    }

    // Clear spikes
    if (this.spikeMesh) {
      this.scene.remove(this.spikeMesh);
      this.spikeMesh = null;
    }
    if (this.spikeLight) {
      this.scene.remove(this.spikeLight);
      this.spikeLight = null;
    }
    this.spikePlanted = false;
    this.spikeExploded = false;
    this.spikeDefused = false;
    this.spikeDefuseProgress = 0;
    this.spikeDefuser = null;

    // Spawn / recreate buy phase barriers
    if (this.buyBarriers.length === 0) {
      this.createBuyBarriers();
    }

    // Set round phase
    this.roundPhase = 'buy';
    this.phaseTimeRemaining = 12; // 12 seconds buy phase for fast gameplay loop!

    this.startRoundTimer();
  }

  startCombatPhase() {
    this.roundPhase = 'combat';
    this.phaseTimeRemaining = this.totalCombatTime;
    this.removeBuyBarriers();
    
    // Play fight whistle sound
    audio.playClassic();
    
    // Close buy menu automatically if still open
    if (!this.ui.buyMenu.classList.contains('hidden')) {
      this.ui.toggleBuyMenu(false);
      document.body.requestPointerLock();
    }
  }

  handleBuyItem(itemKey) {
    const p = this.player;
    let cost = 0;
    let success = false;

    switch (itemKey) {
      case 'classic':
        success = p.weapons.equip('classic');
        break;
      case 'vandal':
        cost = 2900;
        if (p.cash >= cost && !p.weapons.weapons.vandal.owned) {
          p.weapons.weapons.vandal.owned = true;
          p.weapons.equip('vandal');
          p.cash -= cost;
          success = true;
        }
        break;
      case 'heavy-armor':
        cost = 1000;
        if (p.cash >= cost && p.shield < 50) {
          p.shield = 50;
          p.cash -= cost;
          success = true;
        }
        break;
      case 'smoke':
        cost = 100;
        if (p.cash >= cost && p.abilities.buyAbility('smoke')) {
          p.cash -= cost;
          success = true;
        }
        break;
      case 'dash':
        cost = 150;
        if (p.cash >= cost && p.abilities.buyAbility('dash')) {
          p.cash -= cost;
          success = true;
        }
        break;
      case 'wall':
        cost = 200;
        if (p.cash >= cost && p.abilities.buyAbility('wall')) {
          p.cash -= cost;
          success = true;
        }
        break;
    }

    if (success) {
      // Play mechanical buy sound
      audio.playClick(audio.ctx ? audio.ctx.currentTime : 0, 600, 0.05);
      // Refresh UI Buy State
      this.ui.updateBuyMenuState(p.cash, {
        classic: p.weapons.weapons.classic.owned,
        vandal: p.weapons.weapons.vandal.owned,
        shieldFull: p.shield >= 50
      }, p.abilities);
    }
  }

  plantSpike(position) {
    this.spikePlanted = true;
    this.spikePosition.copy(position);
    this.spikePosition.y = 0.1; // flat on floor
    this.spikeTimeRemaining = 45;
    this.spikeBeepTimer = 1.0; // beeps every 1s initially

    // Spawn 3D spike mesh (Black cone with red details)
    const coneGeo = new THREE.CylinderGeometry(0.01, 0.3, 0.9, 5);
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      roughness: 0.6,
      metalness: 0.8
    });
    
    this.spikeMesh = new THREE.Group();
    const body = new THREE.Mesh(coneGeo, coneMat);
    body.position.y = 0.45;
    this.spikeMesh.add(body);

    // Glowing core sphere
    const coreGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = 0.45;
    this.spikeMesh.add(core);

    this.spikeMesh.position.copy(this.spikePosition);
    this.scene.add(this.spikeMesh);

    // Red flashing light
    this.spikeLight = new THREE.PointLight(0xff0000, 3, 10);
    this.spikeLight.position.copy(this.spikePosition).add(new THREE.Vector3(0, 0.5, 0));
    this.scene.add(this.spikeLight);

    // Update UI banners
    this.ui.showAlertBanner('SPIKE YERLEŞTİRİLDİ', 'A Sitesinde - Hemen savun!');
    audio.playSmoke(); // rumble sound
  }

  defuseSpike() {
    this.spikeDefused = true;
    
    // Stop spike defuse hum loops
    if (this.player.defuseHumSound) {
      this.player.defuseHumSound.stop();
      this.player.defuseHumSound = null;
    }
    
    this.endRound(false, 'SPIKE İMHA EDİLDİ (Savunmacılar kazandı)');
  }

  explodeSpike() {
    this.spikeExploded = true;
    
    // Play explosion sound
    audio.playExplosion();

    // Spawn massive growing white sphere
    const sphereGeo = new THREE.SphereGeometry(1, 32, 32);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0x00e1ff,
      transparent: true,
      opacity: 0.95
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.copy(this.spikePosition);
    this.scene.add(sphere);

    // Explode shockwave animation loop
    let scale = 1.0;
    const animateExplosion = () => {
      scale += 1.2;
      sphere.scale.setScalar(scale);
      sphere.material.opacity = 1 - (scale / 45);
      
      if (scale < 45) {
        requestAnimationFrame(animateExplosion);
      } else {
        this.scene.remove(sphere);
      }
    };
    animateExplosion();

    // Inflict lethal damage to player
    const distToPlayer = this.player.position.distanceTo(this.spikePosition);
    if (distToPlayer < 25) {
      this.player.takeDamage(150);
    }

    this.endRound(true, 'SPIKE PATLADI (Saldırganlar kazandı)');
  }

  handlePlayerShot(hitData) {
    // Ateş etme olayını sunucuya gönder ki diğer oyuncularda mermi izi (tracer) çıksın
    if (this.networkManager) {
      this.networkManager.sendShootEvent(hitData.origin, hitData.farPoint);
    }

    // Check collision intersections against network players
    const botTargets = Object.values(this.networkManager.players).filter(p => p.hp > 0);
    
    let hitObject = null;
    let hitDistance = Infinity;
    let hitPoint = null;
    
    // Perform intersections manually for player meshes
    botTargets.forEach(bot => {
      const intersects = hitData.raycaster.intersectObjects(bot.meshGroup.children, true);
      if (intersects.length > 0) {
        const closest = intersects[0];
        if (closest.distance < hitDistance) {
          hitDistance = closest.distance;
          hitObject = bot;
          hitPoint = closest.point;
          
          if (closest.object.userData && closest.object.userData.isHead) {
             hitObject.isHeadshotTemp = true;
          } else {
             hitObject.isHeadshotTemp = false;
          }
        }
      }
    });

    // Check against map walls to see if wall blocks hit
    const mapIntersects = hitData.raycaster.intersectObjects(this.map.visualMeshes, true);
    let wallHitDistance = mapIntersects.length > 0 ? mapIntersects[0].distance : Infinity;

    if (hitObject && hitDistance < wallHitDistance) {
      // Hit a player!
      const isHeadshot = hitObject.isHeadshotTemp || false; 

      const dmg = this.player.weapons.current.damage;
      const damageAmount = isHeadshot ? dmg.head : dmg.body;

      // Sunucuya hasar verildiğini bildir
      this.networkManager.sendHitEvent(hitObject.id, damageAmount, isHeadshot, this.player.weapons.current.name);
      const finalDmgApplied = damageAmount;

      // Trigger UI hitmarker and sound
      this.ui.triggerHitmarker();
      audio.playHitmarker();

      // Show damage billboard numbers
      this.createDamageText(finalDmgApplied.toString(), hitPoint.clone(), isHeadshot ? 0xff4655 : 0xffea00);

      // Öldürme bildirimini sunucu hallediyor ve `playerKilled` eventi gönderiyor.
      // Paramızı yine de yerel artırabiliriz
      if (hitObject.hp - damageAmount <= 0) {
        this.player.cash = Math.min(16000, this.player.cash + 200);
      }
    } 
    else if (mapIntersects.length > 0) {
      // Hit a wall
      const hit = mapIntersects[0];
      this.weaponsImpact(hit.point, hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0));
    }
  }

  weaponsImpact(point, normal) {
    // Delegate spark creation to Weapons manager
    this.player.weapons.createSparks(point, normal);
    // Draw impact bullet hole decals on wall (represented by temporary black circles)
    const holeGeo = new THREE.CircleGeometry(0.04, 8);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide });
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.position.copy(point).addScaledVector(normal, 0.01);
    // Align with wall normal
    hole.lookAt(point.clone().add(normal));
    this.scene.add(hole);

    // Remove decal after 8s
    setTimeout(() => {
      this.scene.remove(hole);
    }, 8000);
  }

  createDamageText(text, position, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    
    ctx.clearRect(0, 0, 64, 64);
    ctx.font = '900 24px Outfit, Arial';
    ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.textAlign = 'center';
    ctx.fillText(text, 32, 40);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position).add(new THREE.Vector3(0, 0.5, 0));
    sprite.scale.set(1.5, 1.5, 1.0);
    this.scene.add(sprite);

    // Animate rising text
    let age = 0;
    const anim = () => {
      age += 0.016;
      sprite.position.y += 0.02;
      sprite.material.opacity = 1 - (age / 0.8);
      if (age < 0.8) {
        requestAnimationFrame(anim);
      } else {
        this.scene.remove(sprite);
      }
    };
    anim();
  }

  endRound(victory, reason) {
    this.roundPhase = 'post_round';
    this.phaseTimeRemaining = this.totalPostRoundTime;

    // Adjust scoreboard
    if (victory) {
      this.scores.attackers++;
      audio.playRoundWin();
    } else {
      this.scores.defenders++;
      audio.playRoundLose();
    }

    // Award round cash ($3000 for win, $1900 loss)
    const roundCash = victory ? 3000 : 1900;
    this.player.cash = Math.min(16000, this.player.cash + roundCash);

    // Unlock pointer so they can view UI easily
    document.exitPointerLock();

    // Show round recap overlay
    this.ui.showRoundEnd(victory, reason, this.scores.attackers, this.scores.defenders, roundCash);

    // Auto trigger next round in 6s
    setTimeout(() => {
      this.resetRound();
    }, this.totalPostRoundTime * 1000);
  }

  checkRoundEndConditions() {
    if (this.roundPhase === 'post_round') return;

    // 1. Attacker is dead (Player died)
    if (this.player.hp <= 0) {
      this.endRound(false, 'OYUNCU ELENDİ (Savunmacılar kazandı)');
      return;
    }

    // 2. All defenders are dead (All enemy players eliminated)
    // Multiplayer'da ağ üzerindeki oyuncuların durumuna bakar
    let aliveEnemies = 0;
    if (this.networkManager) {
      aliveEnemies = Object.values(this.networkManager.players).filter(p => p.hp > 0).length;
    }
    
    // Yalnızca ağda bir oyuncu varsa ve hepsi öldüyse maçı bitir (ya da şimdilik sadece patlama/ölümle bitsin)
    // if (Object.keys(this.networkManager.players).length > 0 && aliveEnemies === 0) {
    //   this.endRound(true, 'TÜM DÜŞMANLAR ELENDİ (Saldırganlar kazandı)');
    // }
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const dt = Math.min(this.clock.getDelta(), 0.1); // Clamp delta time to prevent physics clipping on lag spike

    // Update Player & Camera
    if (this.roundPhase !== 'post_round' && document.pointerLockElement === document.body) {
      this.player.update(dt, this);
    } else {
      // Even if pointer lock is lost, we need to update weapon/particles
      this.player.weapons.update(dt, false);
      const lookDir = new THREE.Vector3();
      this.camera.getWorldDirection(lookDir);
      this.player.abilities.update(dt, this.player.position, lookDir);
    }

    // Update Network Players (Animations etc. could go here)
    // (Sunucudan gelen pozisyonlar zaten onMessage eventlerinde güncelleniyor)

    // Check round win / loss states
    if (this.roundPhase === 'combat') {
      this.checkRoundEndConditions();
    }

    // Update Spike ticking/explosion progress
    if (this.spikePlanted && !this.spikeExploded && !this.spikeDefused) {
      this.spikeTimeRemaining -= dt;
      this.spikeBeepTimer -= dt;

      // Adjust beep pitch/interval based on time remaining (intensity curves)
      let beepInterval = 1.0;
      if (this.spikeTimeRemaining < 5) beepInterval = 0.08;
      else if (this.spikeTimeRemaining < 10) beepInterval = 0.16;
      else if (this.spikeTimeRemaining < 20) beepInterval = 0.35;
      else if (this.spikeTimeRemaining < 30) beepInterval = 0.6;

      if (this.spikeBeepTimer <= 0) {
        this.spikeBeepTimer = beepInterval;
        
        // Flash light and beep audio
        audio.playSpikeBeep(this.spikeTimeRemaining < 15);
        
        this.spikeLight.intensity = 8;
        this.spikeMesh.children[1].material.color.setHex(0xffffff); // Core flashes white
        
        setTimeout(() => {
          if (this.spikeLight) this.spikeLight.intensity = 2;
          if (this.spikeMesh) this.spikeMesh.children[1].material.color.setHex(0xff0000);
        }, 60);
      }

      // Check spike explosion time
      if (this.spikeTimeRemaining <= 0) {
        this.explodeSpike();
      }
    }

    // Format timer digits
    let timeString = '';
    if (this.spikePlanted && !this.spikeDefused && !this.spikeExploded) {
      timeString = '⚠️ SPIKE';
    } else {
      const minutes = Math.floor(this.phaseTimeRemaining / 60);
      const seconds = Math.floor(this.phaseTimeRemaining % 60);
      timeString = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }

    let phaseLabel = 'YAVAŞ LOBİ';
    if (this.roundPhase === 'buy') phaseLabel = 'SATIN ALMA EVRESİ';
    if (this.roundPhase === 'combat') phaseLabel = 'MÜCADELE EVRESİ';
    if (this.roundPhase === 'post_round') phaseLabel = 'RAUNT SONU';

    // Sync HUD displays
    this.ui.updateHUD(this.player, phaseLabel, timeString, this.scores, this.player.abilities.previewActive ? 'wall' : null);

    // Nişangahı ADS (nişan alma) durumunda gizle
    const crosshair = document.getElementById('crosshair-container');
    if (crosshair) {
      if (this.player.weapons.isAds) {
        crosshair.classList.add('ads-hidden');
      } else {
        crosshair.classList.remove('ads-hidden');
      }
    }

    // Renderer render canvas frame
    this.renderer.render(this.scene, this.camera);
  }
}
