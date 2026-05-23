import * as THREE from 'three';
import { audio } from './Audio.js';

export class Bot {
  constructor(name, spawnPos, team, scene, gameMap, waypoints) {
    this.name = name;
    this.position = spawnPos.clone();
    this.team = team; // 'defenders' (guarding sites)
    this.scene = scene;
    this.gameMap = gameMap;
    this.waypoints = waypoints; // Node graph for pathfinding
    
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 25;
    
    // AI States: 'patrolling', 'chasing', 'shooting', 'moving_to_spike', 'defusing'
    this.state = 'patrolling';
    this.speed = 4.0;
    this.currentWaypointIndex = 0;
    this.targetPosition = new THREE.Vector3();
    
    // Shooting timers
    this.lastFireTime = 0;
    this.fireCooldown = 600; // ms
    this.accuracy = 0.75; // 0 (terrible) to 1 (perfect)
    
    // Pathfinding node path
    this.path = [];
    this.lastTargetNode = null;
    
    // Alert state
    this.lastKnownPlayerPos = null;
    this.lostSightTime = 0;
    this.patrolTimer = 0;

    // Visual model representation (Red metallic robot)
    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.scene.add(this.group);
    this.buildMesh();

    this.selectNextPatrolWaypoint();
  }

  buildMesh() {
    // Body (cylinder)
    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.4, 8);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff4655, // Red team color
      roughness: 0.4,
      metalness: 0.8
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.7;
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    // Head (sphere)
    const headGeo = new THREE.SphereGeometry(0.3, 8, 8);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.6;
    head.castShadow = true;
    this.group.add(head);

    // Visor (Glowing blue light)
    const visorGeo = new THREE.BoxGeometry(0.3, 0.08, 0.1);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.6, -0.28);
    this.group.add(visor);

    // Simulated Gun (Black barrel box)
    const gunGeo = new THREE.BoxGeometry(0.1, 0.1, 0.7);
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8 });
    const gun = new THREE.Mesh(gunGeo, gunMat);
    gun.position.set(0.3, 0.8, -0.4);
    this.group.add(gun);
    this.gunMesh = gun;
  }

  takeDamage(amount, isHeadshot) {
    if (this.hp <= 0) return 0;

    const actualDmg = isHeadshot ? amount * 3 : amount;

    // Shield absorption
    const shieldDmg = Math.min(this.shield, actualDmg * 0.5);
    const hpDmg = actualDmg - shieldDmg;

    this.shield -= shieldDmg;
    this.hp -= hpDmg;

    // Show blood particle splash at bot position
    this.createHitSparks(isHeadshot);

    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
    return actualDmg;
  }

  createHitSparks(isHeadshot) {
    // Green/Red cyber sparks
    const particleCount = 8;
    const geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    const mat = new THREE.MeshBasicMaterial({
      color: isHeadshot ? 0xff4655 : 0xffea00
    });

    const sparks = [];
    for (let i = 0; i < particleCount; i++) {
      const p = new THREE.Mesh(geo, mat);
      p.position.copy(this.position).add(new THREE.Vector3(0, 1.2, 0));
      this.scene.add(p);

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        (Math.random() * 3) + 2,
        (Math.random() - 0.5) * 4
      );
      sparks.push({ mesh: p, vel: vel, age: 0 });
    }

    const updateParticles = () => {
      const dt = 0.016;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.vel.y -= 9.8 * dt; // Gravity
        if (s.age >= 0.4) {
          this.scene.remove(s.mesh);
          sparks.splice(i, 1);
        }
      }
      if (sparks.length > 0) {
        requestAnimationFrame(updateParticles);
      }
    };
    updateParticles();
  }

  die() {
    this.scene.remove(this.group);
    // Visual explosion of robot blocks
    const partsCount = 5;
    const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const mat = new THREE.MeshStandardMaterial({ color: 0xff4655, metalness: 0.8 });
    const gibs = [];

    for (let i = 0; i < partsCount; i++) {
      const gib = new THREE.Mesh(geo, mat);
      gib.position.copy(this.position).add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.5,
        Math.random() * 1.5,
        (Math.random() - 0.5) * 0.5
      ));
      this.scene.add(gib);
      gibs.push({
        mesh: gib,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          Math.random() * 4 + 2,
          (Math.random() - 0.5) * 6
        ),
        rot: new THREE.Vector3(Math.random() * 5, Math.random() * 5, Math.random() * 5),
        age: 0
      });
    }

    const updateGibs = () => {
      const dt = 0.016;
      gibs.forEach((g, idx) => {
        g.age += dt;
        g.mesh.position.addScaledVector(g.vel, dt);
        g.vel.y -= 12 * dt;
        g.mesh.rotation.addScaledVector(g.rot, dt);

        if (g.mesh.position.y <= 0.15) {
          g.mesh.position.y = 0.15;
          g.vel.set(0, 0, 0);
          g.rot.set(0, 0, 0);
        }

        if (g.age > 4) {
          this.scene.remove(g.mesh);
        }
      });

      if (gibs.some(g => g.age <= 4)) {
        setTimeout(updateGibs, 16);
      }
    };
    updateGibs();
  }

  update(dt, player, gameInstance) {
    if (this.hp <= 0) return;

    const now = Date.now();
    const distToPlayer = this.position.distanceTo(player.position);
    
    // 1. Line of Sight Check (Player detection)
    let canSeePlayer = false;
    
    // Max visibility distance
    if (distToPlayer <= 45) {
      const eyePos = this.position.clone().add(new THREE.Vector3(0, 1.6, 0));
      const playerEyePos = player.position.clone(); // camera is at eye height

      // Check if sight blocked by Sage wall or Map wall
      const dir = new THREE.Vector3().subVectors(playerEyePos, eyePos).normalize();
      const raycaster = new THREE.Raycaster(eyePos, dir, 0.1, distToPlayer);
      const intersects = raycaster.intersectObjects(this.gameMap.visualMeshes);
      
      const wallHit = intersects.length > 0 && intersects[0].distance < distToPlayer - 1.0;
      const smokeBlocked = player.abilities.checkSightBlockedBySmoke(eyePos, playerEyePos);

      if (!wallHit && !smokeBlocked && player.hp > 0) {
        canSeePlayer = true;
        this.lastKnownPlayerPos = player.position.clone();
      }
    }

    // 2. State Machine transitions
    if (gameInstance.spikePlanted && !gameInstance.spikeExploded && gameInstance.spikeDefuser === null) {
      // Defensive AI: If Spike is planted and not being defused, priority is to defuse it!
      this.state = 'moving_to_spike';
    } 
    else if (canSeePlayer) {
      this.state = distToPlayer < 20 ? 'shooting' : 'chasing';
    } 
    else if (this.state === 'shooting' || this.state === 'chasing') {
      // Lost sight
      if (this.lastKnownPlayerPos) {
        this.state = 'chasing'; // Move to last known position
        if (this.position.distanceTo(this.lastKnownPlayerPos) < 2.0) {
          this.state = 'patrolling';
          this.lastKnownPlayerPos = null;
        }
      } else {
        this.state = 'patrolling';
      }
    }

    // 3. State Behavior Logic
    switch (this.state) {
      case 'patrolling':
        this.speed = 3.5;
        this.patrolBehavior(dt);
        break;

      case 'chasing':
        this.speed = 5.0;
        if (this.lastKnownPlayerPos) {
          this.targetPosition.copy(this.lastKnownPlayerPos);
          this.moveToTarget(dt);
        } else {
          this.state = 'patrolling';
        }
        break;

      case 'shooting':
        // Stand still and rotate to face player
        this.speed = 0;
        this.facePosition(player.position);
        
        // Firing logic
        if (now - this.lastFireTime > this.fireCooldown) {
          this.lastFireTime = now;
          this.fireAtPlayer(player);
        }
        break;

      case 'moving_to_spike':
        this.speed = 5.2; // Run fast to spike
        this.targetPosition.copy(gameInstance.spikePosition);
        
        const distToSpike = this.position.distanceTo(gameInstance.spikePosition);
        if (distToSpike < 2.5) {
          this.state = 'defusing';
          // Register as active defuser if no one else is defusing
          if (gameInstance.spikeDefuser === null) {
            gameInstance.spikeDefuser = this;
            this.defuseHumSound = audio.playDefuseHum();
          }
        } else {
          this.moveToTarget(dt);
        }
        break;

      case 'defusing':
        this.speed = 0;
        this.facePosition(gameInstance.spikePosition);

        // Keep defusing
        if (gameInstance.spikeDefuser === this) {
          gameInstance.spikeDefuseProgress += dt / 7.0; // 7 seconds
          gameInstance.ui.showSpikeProgressBar(`${this.name.toUpperCase()} SPIKE ÇÖZÜYOR...`, gameInstance.spikeDefuseProgress);
          
          if (gameInstance.spikeDefuseProgress >= 1.0) {
            if (this.defuseHumSound) {
              this.defuseHumSound.stop();
              this.defuseHumSound = null;
            }
            gameInstance.defuseSpike();
          }
        } else {
          // Someone else is defusing, guard them
          this.state = 'patrolling';
        }
        break;
    }

    // Cancel defuse if shocked, shot, or state changed
    if (this.state !== 'defusing' && this.defuseHumSound) {
      this.defuseHumSound.stop();
      this.defuseHumSound = null;
      if (gameInstance.spikeDefuser === this) {
        gameInstance.spikeDefuser = null;
      }
    }
  }

  patrolBehavior(dt) {
    this.patrolTimer -= dt;
    
    const distToTarget = this.position.distanceTo(this.targetPosition);
    if (distToTarget < 2.0 || this.patrolTimer <= 0) {
      this.selectNextPatrolWaypoint();
      this.patrolTimer = 12.0; // Limit waypoint time to avoid getting stuck
    }

    this.moveToTarget(dt);
  }

  selectNextPatrolWaypoint() {
    if (this.waypoints && this.waypoints.length > 0) {
      const idx = Math.floor(Math.random() * this.waypoints.length);
      this.targetPosition.copy(this.waypoints[idx]);
    } else {
      // Fallback random point around current position
      this.targetPosition.set(
        this.position.x + (Math.random() - 0.5) * 15,
        this.position.y,
        this.position.z + (Math.random() - 0.5) * 15
      );
    }
  }

  moveToTarget(dt) {
    // Walk directly towards target position (horizontal only)
    const dir = new THREE.Vector3()
      .subVectors(this.targetPosition, this.position);
    dir.y = 0;
    
    if (dir.length() > 0.1) {
      dir.normalize();
      
      // Face movement direction
      const angle = Math.atan2(dir.x, dir.z);
      this.group.rotation.y = angle;

      const oldPos = this.position.clone();
      this.position.addScaledVector(dir, this.speed * dt);
      
      // Resolve wall collisions
      const resolved = this.gameMap.resolveCollision(this.position, oldPos, 0.7);
      this.position.copy(resolved);
      
      this.group.position.copy(this.position);
    }
  }

  facePosition(targetPos) {
    const dir = new THREE.Vector3()
      .subVectors(targetPos, this.position);
    dir.y = 0;
    
    if (dir.length() > 0.1) {
      dir.normalize();
      const angle = Math.atan2(dir.x, dir.z);
      this.group.rotation.y = angle;
    }
  }

  fireAtPlayer(player) {
    // Visual gun barrel world coordinate
    const gunWorldPos = new THREE.Vector3(0.3, 0.8, -0.7);
    gunWorldPos.applyMatrix4(this.group.matrixWorld);

    // Calculate direction with random error based on accuracy
    const playerTarget = player.position.clone();
    // Add random scatter based on difficulty/accuracy
    const errorScale = (1 - this.accuracy) * 1.5;
    playerTarget.add(new THREE.Vector3(
      (Math.random() - 0.5) * errorScale,
      (Math.random() - 0.5) * errorScale - 0.2, // Shoot chest level
      (Math.random() - 0.5) * errorScale
    ));

    const shootDir = new THREE.Vector3().subVectors(playerTarget, gunWorldPos).normalize();

    // Trigger visual tracer laser line
    const tracerGeo = new THREE.BufferGeometry().setFromPoints([gunWorldPos, playerTarget]);
    const tracerMat = new THREE.LineBasicMaterial({
      color: 0xff4655, // Red laser for enemy shots
      transparent: true,
      opacity: 0.8
    });
    const line = new THREE.Line(tracerGeo, tracerMat);
    this.scene.add(line);

    setTimeout(() => {
      this.scene.remove(line);
    }, 100);

    // Play classic pop sound
    audio.playClassic();

    // Raycast hit check on player
    const distToPlayer = this.position.distanceTo(player.position);
    const raycaster = new THREE.Raycaster(gunWorldPos, shootDir, 0.1, distToPlayer + 2.0);
    const intersects = raycaster.intersectObjects(this.gameMap.visualMeshes);
    
    const hitWallFirst = intersects.length > 0 && intersects[0].distance < distToPlayer - 0.8;

    if (!hitWallFirst) {
      // Direct hit! Apply damage
      // Hit probability increases if player is standing still
      const hitChance = this.accuracy + (player.velocity.length() < 1 ? 0.15 : -0.15);
      
      if (Math.random() < hitChance) {
        // Headshot chance (10%)
        const isHeadshot = Math.random() < 0.15;
        const damage = isHeadshot ? 75 : 25; // Enemy weapon deals 25 base damage
        
        player.takeDamage(damage);
        
        // Trigger UI screen flash
        gameInstance.ui.triggerDamageVignette();
        
        // Show hit log in console or check if player died
        if (player.hp <= 0) {
          gameInstance.ui.addToKillFeed(this.name, 'Oyuncu', 'Vandal', false);
        }
      }
    }
  }
}

export class BotManager {
  constructor(scene, gameMap) {
    this.scene = scene;
    this.gameMap = gameMap;
    this.bots = [];

    // Pre-defined nodes for navigation/patrolling (adjusted to not collide with crates)
    this.patrolNodes = [
      new THREE.Vector3(-25, 0.1, -22), // Site A Back
      new THREE.Vector3(-35, 0.1, -15), // Site A Left
      new THREE.Vector3(-18, 0.1, -10), // Site A Front Right
      new THREE.Vector3(25, 0.1, -22),  // Site B Back
      new THREE.Vector3(35, 0.1, -15),  // Site B Right
      new THREE.Vector3(18, 0.1, -10),  // Site B Front Left
      new THREE.Vector3(0, 0.1, -8),     // Mid Back
      new THREE.Vector3(-8, 0.1, 5),     // Mid Front Left
      new THREE.Vector3(8, 0.1, 5),      // Mid Front Right
      new THREE.Vector3(0, 0.1, -20)     // Mid Defender
    ];
  }

  spawnRoundBots() {
    this.clearBots();

    // Spawn 3 bots
    // Bot 1: Guards Site A (Spawned back away from center crate)
    const bot1 = new Bot(
      'Ares Bot',
      new THREE.Vector3(-25, 0.1, -22),
      'defenders',
      this.scene,
      this.gameMap,
      [
        this.patrolNodes[0], // Site A Back
        this.patrolNodes[1], // Site A Left
        this.patrolNodes[2]  // Site A Front Right
      ]
    );

    // Bot 2: Guards Site B (Spawned back away from center crate)
    const bot2 = new Bot(
      'Brim Bot',
      new THREE.Vector3(25, 0.1, -22),
      'defenders',
      this.scene,
      this.gameMap,
      [
        this.patrolNodes[3], // Site B Back
        this.patrolNodes[4], // Site B Right
        this.patrolNodes[5]  // Site B Front Left
      ]
    );

    // Bot 3: Patrols Mid (Spawned back away from center crate)
    const bot3 = new Bot(
      'Viper Bot',
      new THREE.Vector3(0, 0.1, -8),
      'defenders',
      this.scene,
      this.gameMap,
      [
        this.patrolNodes[6], // Mid Back
        this.patrolNodes[7], // Mid Front Left
        this.patrolNodes[8], // Mid Front Right
        this.patrolNodes[9]  // Mid Defender
      ]
    );

    // Make bot3 a bit more accurate for mid-fight
    bot3.accuracy = 0.85;

    this.bots.push(bot1, bot2, bot3);
  }

  clearBots() {
    this.bots.forEach(bot => {
      if (bot.defuseHumSound) bot.defuseHumSound.stop();
      this.scene.remove(bot.group);
    });
    this.bots = [];
  }

  update(dt, player, gameInstance) {
    this.bots.forEach(bot => {
      bot.update(dt, player, gameInstance);
    });
  }

  getAliveCount() {
    return this.bots.filter(b => b.hp > 0).length;
  }
}
