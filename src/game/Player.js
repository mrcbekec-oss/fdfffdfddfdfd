import * as THREE from 'three';
import { WeaponManager, WEAPON_TYPES } from './Weapons.js';
import { AbilitiesManager } from './Abilities.js';
import { audio } from './Audio.js';

export class Player {
  constructor(scene, camera, gameMap) {
    this.scene = scene;
    this.camera = camera;
    this.gameMap = gameMap;

    // Movement attributes
    this.height = 1.6; // Eye height
    this.position = new THREE.Vector3().copy(this.gameMap.attackerSpawn);
    this.position.y = this.height;
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.onGround = true;
    this.moveSpeed = 7.0; // standard speed
    this.sensitivity = 0.0022;
    this.bobTime = 0; // Track head bobbing time

    // Camera setup
    this.camera.position.copy(this.position);
    this.camera.rotation.order = 'YXZ'; // Yaw then Pitch

    // Player states
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 0;
    this.maxShield = 50;
    this.cash = 800; // Starts at 800 (Pistol round)

    // Keyboard & Mouse inputs state
    this.keys = {
      w: false, a: false, s: false, d: false,
      space: false, shift: false,
      q: false, e: false, c: false, b: false,
      key1: false, key2: false, key4: false,
      leftClick: false, rightClick: false
    };

    // Spike actions
    this.spikeProgress = 0; // 0 to 1
    this.spikeActiveAction = null; // 'planting' or 'defusing'
    this.defuseHumSound = null; // Keep track of active loop

    // Jett dash state
    this.dashActive = false;
    this.dashTimer = 0;
    this.originalFov = 70;

    // Sub managers
    this.weapons = new WeaponManager(this.scene, this.camera);
    this.abilities = new AbilitiesManager(this.scene, this.camera, this.gameMap);

    this.setupInputListeners();
  }

  setupInputListeners() {
    // Mouse look
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== document.body) return;

      this.camera.rotation.y -= e.movementX * this.sensitivity;
      this.camera.rotation.x -= e.movementY * this.sensitivity;
      
      // Clamp pitch (-85deg to +85deg)
      const maxPitch = Math.PI / 2.15;
      this.camera.rotation.x = Math.max(-maxPitch, Math.min(maxPitch, this.camera.rotation.x));
    });

    // Mouse buttons
    document.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== document.body) return;
      if (e.button === 0) this.keys.leftClick = true; // shoot or place wall
      if (e.button === 2) this.keys.rightClick = true; // ADS
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.keys.leftClick = false;
      if (e.button === 2) this.keys.rightClick = false;
    });

    // Keyboard buttons
    document.addEventListener('keydown', (e) => {
      const code = e.code;
      if (document.pointerLockElement !== document.body && code !== 'KeyB') return;

      this.handleKey(code, true);
    });

    document.addEventListener('keyup', (e) => {
      this.handleKey(e.code, false);
    });
  }

  handleKey(code, isDown) {
    switch (code) {
      case 'KeyW': this.keys.w = isDown; break;
      case 'KeyA': this.keys.a = isDown; break;
      case 'KeyS': this.keys.s = isDown; break;
      case 'KeyD': this.keys.d = isDown; break;
      case 'Space': this.keys.space = isDown; break;
      case 'ShiftLeft': this.keys.shift = isDown; break;
      case 'KeyQ': this.keys.q = isDown; break;
      case 'KeyE': this.keys.e = isDown; break;
      case 'KeyC': this.keys.c = isDown; break;
      case 'KeyB': this.keys.b = isDown; break;
      case 'Digit1': this.keys.key1 = isDown; break;
      case 'Digit2': this.keys.key2 = isDown; break;
      case 'Digit4': this.keys.key4 = isDown; break;
    }
  }

  takeDamage(amount) {
    if (this.hp <= 0) return;
    
    // Shield absorbs 66% of damage, remainder goes to HP
    const shieldDmg = Math.min(this.shield, amount * 0.66);
    const hpDmg = amount - shieldDmg;

    this.shield -= shieldDmg;
    this.hp -= hpDmg;

    if (this.hp <= 0) {
      this.hp = 0;
      this.onDeath();
    }
  }

  onDeath() {
    if (this.defuseHumSound) {
      this.defuseHumSound.stop();
      this.defuseHumSound = null;
    }
    // Handled in parent game.js loop
  }

  reset(spawnAtAttacker = true) {
    this.hp = 100;
    this.shield = this.shield > 0 ? this.shield : 0; // keep shield from buy phase if they survived
    this.position.copy(spawnAtAttacker ? this.gameMap.attackerSpawn : this.gameMap.defenderSpawn);
    this.position.y = this.height;
    this.velocity.set(0, 0, 0);
    this.camera.position.copy(this.position);
    this.camera.rotation.set(0, spawnAtAttacker ? 0 : Math.PI, 0);
    
    this.weapons.equip('classic');
    this.weapons.weapons.classic.clip = WEAPON_TYPES.classic.clipSize;
    this.weapons.weapons.vandal.clip = WEAPON_TYPES.vandal.clipSize;

    this.spikeProgress = 0;
    this.spikeActiveAction = null;
    if (this.defuseHumSound) {
      this.defuseHumSound.stop();
      this.defuseHumSound = null;
    }
    
    this.dashActive = false;
    this.camera.fov = this.originalFov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, gameInstance) {
    const now = Date.now();

    // 1. Handle Weapons Switch / Reload / Shoots
    if (this.keys.key1) this.weapons.equip('vandal');
    if (this.keys.key2) this.weapons.equip('classic');
    if (this.keys.rightClick && !this.weapons.reloading) {
      // Toggle ADS on click
      this.weapons.toggleAds();
      this.keys.rightClick = false; // Reset to avoid double toggle
    }

    // Firing logic
    let isMoving = this.keys.w || this.keys.a || this.keys.s || this.keys.d;
    if (this.keys.leftClick) {
      if (this.abilities.previewActive) {
        // If Sage wall placement is active, confirm it
        const lookDir = new THREE.Vector3();
        this.camera.getWorldDirection(lookDir);
        this.abilities.confirmWallPlacement(lookDir);
        this.keys.leftClick = false; // Reset placement
      } else {
        // Normal shoot
        const hitData = this.weapons.fire(isMoving);
        if (hitData) {
          gameInstance.handlePlayerShot(hitData);
        }
      }
    }

    // 2. Handle Abilities Keys
    if (this.keys.q) {
      this.abilities.useSmoke();
      this.keys.q = false;
    }
    if (this.keys.e) {
      const dashResult = this.abilities.useDash();
      if (dashResult) {
        this.dashActive = true;
        this.dashTimer = 0.3; // dash duration
        this.originalFov = dashResult.originalFov;
      }
      this.keys.e = false;
    }
    if (this.keys.c) {
      this.abilities.startWallPlacement();
      this.keys.c = false;
    }

    // 3. Movement Physics (WASD, Gravity, Jumps)
    // Local move vector
    const move = new THREE.Vector3(0, 0, 0);
    if (this.keys.w) move.z -= 1;
    if (this.keys.s) move.z += 1;
    if (this.keys.a) move.x -= 1;
    if (this.keys.d) move.x += 1;
    move.normalize();

    // Rotate move vector according to camera horizontal look direction (yaw)
    const yaw = this.camera.rotation.y;
    const moveDirection = new THREE.Vector3(
      move.x * Math.cos(yaw) + move.z * Math.sin(yaw),
      0,
      move.z * Math.cos(yaw) - move.x * Math.sin(yaw)
    ).normalize();

    // Speed modifiers
    let currentSpeed = this.moveSpeed;
    if (this.keys.shift) currentSpeed *= 0.45; // Walk silently
    if (this.weapons.isAds) currentSpeed *= 0.6; // ADS zooms slow movement
    if (this.abilities.previewActive) currentSpeed *= 0.5;

    // Apply movement velocities
    if (this.dashActive) {
      // Dash override movement
      this.dashTimer -= dt;
      
      let dashDir = moveDirection.length() > 0 ? moveDirection : new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).negate();
      this.velocity.x = dashDir.x * 28.0; // Fast push
      this.velocity.z = dashDir.z * 28.0;
      
      if (this.dashTimer <= 0) {
        this.dashActive = false;
        // Restore camera FOV
        this.camera.fov = this.originalFov;
        this.camera.updateProjectionMatrix();
      }
    } else {
      // Normal walk velocity (lerping for smooth stops/starts)
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveDirection.x * currentSpeed, dt * 10);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveDirection.z * currentSpeed, dt * 10);
    }

    // Gravity
    if (!this.onGround) {
      this.velocity.y -= 22.0 * dt; // Gravity acceleration
    }

    // Jumping
    if (this.keys.space && this.onGround) {
      this.velocity.y = 8.5; // Jump impulse
      this.onGround = false;
    }

    // Position tentative movement
    const oldPos = this.position.clone();
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    // Map boundary / Wall physics collisions
    const resolvedPos = this.gameMap.resolveCollision(this.position, oldPos, 0.7);
    this.position.copy(resolvedPos);

    // Floor collision
    if (this.position.y <= this.height) {
      this.position.y = this.height;
      this.velocity.y = 0;
      this.onGround = true;
    }

    // 4. Head Bobbing (View Bobbing) when walking (gives movement feedback)
    if (isMoving && this.onGround && !this.dashActive) {
      const speedMult = this.keys.shift ? 0.5 : 1.0;
      this.bobTime += dt * 10.0 * speedMult;
    } else {
      this.bobTime = THREE.MathUtils.lerp(this.bobTime, 0, dt * 5);
    }

    let bobY = 0;
    let bobRoll = 0;
    if (isMoving && this.onGround && !this.dashActive) {
      const bobAmplitudeY = this.keys.shift ? 0.03 : 0.07;
      bobY = Math.sin(this.bobTime) * bobAmplitudeY;
      bobRoll = Math.cos(this.bobTime * 0.5) * (this.keys.shift ? 0.004 : 0.01);
    }

    // Sync camera container position to player physics position (with vertical bob)
    this.camera.position.copy(this.position);
    this.camera.position.y += bobY;
    
    // Apply camera roll tilt
    this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, bobRoll, dt * 10);

    // 4. Abilities & Weapon update timers
    this.weapons.update(dt, moveDirection.length() > 0);
    
    const lookDir = new THREE.Vector3();
    this.camera.getWorldDirection(lookDir);
    this.abilities.update(dt, this.position, lookDir);

    // Dynamic FOV restore for dash
    if (this.dashActive) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.originalFov, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    // 5. Spike Plant / Defuse Interactions
    this.updateSpikeInteractions(dt, gameInstance);
  }

  updateSpikeInteractions(dt, gameInstance) {
    const spikeZone = this.gameMap.checkSpikeZone(this.position);
    
    // Check if player is holding plant/defuse button (4)
    if (this.keys.key4 && this.onGround && !this.dashActive && !this.weapons.reloading) {
      // Attacker: Plants Spike
      if (gameInstance.playerTeam === 'attackers' && !gameInstance.spikePlanted && spikeZone) {
        if (this.spikeActiveAction !== 'planting') {
          this.spikeActiveAction = 'planting';
          this.spikeProgress = 0;
        }
        
        this.spikeProgress += dt / 4.0; // 4.0 seconds to plant
        gameInstance.ui.showSpikeProgressBar('SPIKE YERLEŞTİRİLİYOR...', this.spikeProgress);
        
        if (this.spikeProgress >= 1.0) {
          gameInstance.plantSpike(this.position.clone());
          this.resetSpikeAction(gameInstance);
        }
      }
      // Defender: Defuses Spike
      else if (gameInstance.playerTeam === 'defenders' && gameInstance.spikePlanted && !gameInstance.spikeExploded) {
        // Must be near the spike mesh to defuse
        const distToSpike = this.position.distanceTo(gameInstance.spikePosition);
        if (distToSpike < 4.0) {
          if (this.spikeActiveAction !== 'defusing') {
            this.spikeActiveAction = 'defusing';
            this.spikeProgress = gameInstance.spikeDefuseProgress; // Resume half defusal progress if applicable
            this.defuseHumSound = audio.playDefuseHum();
          }

          this.spikeProgress += dt / 7.0; // 7.0 seconds total to defuse
          gameInstance.ui.showSpikeProgressBar('SPIKE ÇÖZÜLÜYOR...', this.spikeProgress);
          
          if (this.spikeProgress >= 1.0) {
            gameInstance.defuseSpike();
            this.resetSpikeAction(gameInstance);
          }
        } else {
          this.resetSpikeAction(gameInstance);
        }
      } else {
        this.resetSpikeAction(gameInstance);
      }
    } else {
      this.resetSpikeAction(gameInstance);
    }
  }

  resetSpikeAction(gameInstance) {
    if (this.spikeActiveAction === 'defusing' && this.defuseHumSound) {
      this.defuseHumSound.stop();
      this.defuseHumSound = null;
    }
    
    // Save half defuse progress in Valorant (starts at 50% if defused past half)
    if (this.spikeActiveAction === 'defusing' && gameInstance) {
      if (this.spikeProgress >= 0.5 && gameInstance.spikeDefuseProgress < 0.5) {
        gameInstance.spikeDefuseProgress = 0.5;
      }
    }

    this.spikeActiveAction = null;
    this.spikeProgress = 0;
    if (gameInstance && gameInstance.ui) {
      gameInstance.ui.hideSpikeProgressBar();
    }
  }
}
