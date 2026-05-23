import * as THREE from 'three';
import { audio } from './Audio.js';

export const WEAPON_TYPES = {
  classic: {
    name: 'CLASSIC',
    damage: { head: 78, body: 26, leg: 22 },
    fireRate: 350, // ms between shots
    clipSize: 12,
    reserveMax: 36,
    recoilY: 0.015,
    recoilX: 0.005,
    spreadStand: 0.015,
    spreadMove: 0.04,
    reloadTime: 1500, // ms
    price: 0,
    meshColor: 0x8896a2,
    barrelLength: 0.8
  },
  vandal: {
    name: 'VANDAL',
    damage: { head: 150, body: 40, leg: 33 },
    fireRate: 100, // 10 rounds per second
    clipSize: 30,
    reserveMax: 90,
    recoilY: 0.022,
    recoilX: 0.008,
    spreadStand: 0.005,
    spreadMove: 0.06,
    reloadTime: 2200,
    price: 2900,
    meshColor: 0xff4655,
    barrelLength: 1.4
  }
};

export class WeaponManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.currentType = 'classic';
    this.weapons = {
      classic: {
        clip: WEAPON_TYPES.classic.clipSize,
        reserve: WEAPON_TYPES.classic.reserveMax,
        owned: true
      },
      vandal: {
        clip: WEAPON_TYPES.vandal.clipSize,
        reserve: WEAPON_TYPES.vandal.reserveMax,
        owned: false
      }
    };
    
    this.lastFireTime = 0;
    this.reloading = false;
    this.reloadEndTime = 0;
    this.shotCount = 0; // Track consecutive shots for recoil accumulation
    this.lastShotTime = 0;
    this.isAds = false; // Aim Down Sights (Zoom)

    // Recoil offset variables (applied to camera view and raycast)
    this.recoilOffset = new THREE.Vector2(0, 0);

    // Muzzle flash / Tracer group
    this.tracers = [];
    this.sparks = [];

    // Create weapon visual mesh
    this.weaponGroup = new THREE.Group();
    this.camera.add(this.weaponGroup);
    this.buildWeaponMesh();
  }

  get current() {
    return WEAPON_TYPES[this.currentType];
  }

  get state() {
    return this.weapons[this.currentType];
  }

  equip(type) {
    if (!this.weapons[type].owned) return false;
    
    this.currentType = type;
    this.isAds = false;
    this.reloading = false;
    this.shotCount = 0;
    this.buildWeaponMesh();
    
    // Play reload click to indicate switch
    audio.playClick(audio.ctx ? audio.ctx.currentTime : 0, 800, 0.05);
    return true;
  }

  buildWeaponMesh() {
    // Clear previous meshes
    while(this.weaponGroup.children.length > 0){
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }

    const type = this.current;
    
    // Weapon model group
    const gunBodyGroup = new THREE.Group();
    
    // Main body
    const bodyGeo = new THREE.BoxGeometry(0.12, 0.15, 0.6);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: type.meshColor,
      roughness: 0.4,
      metalness: 0.8,
      emissive: type.meshColor,
      emissiveIntensity: 0.2 // Glow in the dark
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    gunBodyGroup.add(bodyMesh);

    // Barrel
    const barrelGeo = new THREE.CylinderGeometry(0.03, 0.03, type.barrelLength, 8);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      metalness: 0.9,
      emissive: 0x111111,
      emissiveIntensity: 0.05
    });
    const barrelMesh = new THREE.Mesh(barrelGeo, barrelMat);
    barrelMesh.rotation.x = Math.PI / 2;
    barrelMesh.position.set(0, 0.04, -type.barrelLength / 2 - 0.2);
    gunBodyGroup.add(barrelMesh);

    // Magazine
    const magGeo = new THREE.BoxGeometry(0.08, 0.22, 0.12);
    const magMesh = new THREE.Mesh(magGeo, bodyMat);
    magMesh.position.set(0, -0.12, -0.1);
    magMesh.rotation.x = -Math.PI / 12;
    gunBodyGroup.add(magMesh);

    // Scope
    const scopeGeo = new THREE.BoxGeometry(0.05, 0.05, 0.25);
    const scopeMesh = new THREE.Mesh(scopeGeo, barrelMat);
    scopeMesh.position.set(0, 0.1, -0.05);
    gunBodyGroup.add(scopeMesh);

    // Gun offset positioning in camera space (hip fire position)
    gunBodyGroup.position.set(0.18, -0.16, -0.38);
    
    this.weaponGroup.add(gunBodyGroup);
    this.visualMesh = gunBodyGroup;
    this.defaultPos = new THREE.Vector3(0.18, -0.16, -0.38);
    this.adsPos = new THREE.Vector3(0, -0.11, -0.3); // Aimed center position
  }

  update(dt, isMoving) {
    const now = Date.now();
    
    // Recoil recovery
    if (now - this.lastShotTime > 250) {
      this.shotCount = Math.max(0, this.shotCount - dt * 10);
      this.recoilOffset.lerp(new THREE.Vector2(0, 0), dt * 12);
    }

    // Handle reload completion
    if (this.reloading && now >= this.reloadEndTime) {
      this.reloading = false;
      
      const type = this.current;
      const state = this.state;
      const needed = type.clipSize - state.clip;
      const fill = Math.min(needed, state.reserve);
      
      state.clip += fill;
      state.reserve -= fill;
    }

    // Weapon positioning (ADS Zoom vs Hip Fire)
    const targetPos = this.isAds ? this.adsPos.clone() : this.defaultPos.clone();

    // Weapon sway based on movement
    if (isMoving && !this.isAds) {
      const time = now * 0.007;
      targetPos.x += Math.sin(time) * 0.025;
      targetPos.y += Math.abs(Math.cos(time * 2)) * 0.015;
      targetPos.z += Math.cos(time) * 0.015;
    }
    
    this.visualMesh.position.lerp(targetPos, dt * 12);

    // Recover weapon recoil rotations back to normal (FIXES DISAPPEARING WEAPON BUG!)
    this.visualMesh.rotation.x = THREE.MathUtils.lerp(this.visualMesh.rotation.x, 0, dt * 10);
    this.visualMesh.rotation.y = THREE.MathUtils.lerp(this.visualMesh.rotation.y, 0, dt * 10);
    this.visualMesh.rotation.z = THREE.MathUtils.lerp(this.visualMesh.rotation.z, 0, dt * 10);

    // ADS: Nişan alınca silahı saydamlaştır
    const targetOpacity = this.isAds ? 0.0 : 1.0;
    this.visualMesh.traverse(child => {
      if (child.isMesh && child.material) {
        if (child.material.opacity === undefined || !child.material.transparent) {
          child.material = child.material.clone();
          child.material.transparent = true;
        }
        child.material.opacity = THREE.MathUtils.lerp(child.material.opacity, targetOpacity, dt * 14);
        child.visible = child.material.opacity > 0.01;
      }
    });

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tracer = this.tracers[i];
      tracer.age += dt;
      if (tracer.age >= 0.15) {
        this.scene.remove(tracer.mesh);
        this.tracers.splice(i, 1);
      } else {
        tracer.mesh.material.opacity = 1 - (tracer.age / 0.15);
      }
    }

    // Update spark particles
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.age += dt;
      if (spark.age >= 0.3) {
        this.scene.remove(spark.mesh);
        this.sparks.splice(i, 1);
      } else {
        spark.mesh.position.addScaledVector(spark.velocity, dt);
        spark.mesh.scale.multiplyScalar(0.9);
      }
    }
  }

  fire(isMoving) {
    const now = Date.now();
    const type = this.current;
    const state = this.state;

    // Check shoot conditions
    if (this.reloading) return false;
    if (state.clip <= 0) {
      this.reload();
      return false;
    }
    if (now - this.lastFireTime < type.fireRate) return false;

    this.lastFireTime = now;
    this.lastShotTime = now;
    state.clip--;

    // Increase shot count for recoil calculation
    this.shotCount = Math.min(10, this.shotCount + 1);

    // Calculate spread
    let baseSpread = isMoving ? type.spreadMove : type.spreadStand;
    if (this.isAds) {
      baseSpread *= 0.3; // ADS decreases spread drastically
    }

    // Accumulate recoil
    const recoilYAccum = type.recoilY * (1 + this.shotCount * 0.15);
    const recoilXAccum = type.recoilX * (Math.sin(this.shotCount) * 0.5);

    this.recoilOffset.y += recoilYAccum;
    this.recoilOffset.x += recoilXAccum;

    // Play synthesized sound
    if (this.currentType === 'vandal') {
      audio.playVandal();
    } else {
      audio.playClassic();
    }

    // Recoil kick animation
    this.visualMesh.position.z += 0.08; // Gun pushes back
    this.visualMesh.rotation.x -= 0.05;

    // Muzzle flash visual
    this.createMuzzleFlash();

    // Fire Raycast
    const hitData = this.castFireRay(baseSpread);

    // Create Tracer Line (use far point if no specific hit point)
    this.createTracer(hitData.origin, hitData.farPoint);

    // Return target hit data for game loop damage handling
    return hitData;
  }

  reload() {
    const type = this.current;
    const state = this.state;

    if (this.reloading) return;
    if (state.clip === type.clipSize) return;
    if (state.reserve <= 0) return;

    this.reloading = true;
    this.isAds = false;
    this.reloadEndTime = Date.now() + type.reloadTime;

    audio.playReload();
  }

  toggleAds() {
    this.isAds = !this.isAds;
    // Play scope click
    audio.playClick(audio.ctx ? audio.ctx.currentTime : 0, 1000, 0.03);
  }

  createMuzzleFlash() {
    // Generate a temporary bright sphere at the gun barrel
    const barrelPos = new THREE.Vector3(0, 0, -this.current.barrelLength - 0.2);
    // Convert barrel position to world coordinates
    barrelPos.applyMatrix4(this.visualMesh.matrixWorld);

    const flashGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffea00,
      transparent: true,
      opacity: 0.9
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.copy(barrelPos);
    this.scene.add(flashMesh);

    // Dynamic light flash
    const flashLight = new THREE.PointLight(0xffaa00, 2, 8);
    flashLight.position.copy(barrelPos);
    this.scene.add(flashLight);

    setTimeout(() => {
      this.scene.remove(flashMesh);
      this.scene.remove(flashLight);
    }, 45);
  }

  createTracer(start, end) {
    const mat = new THREE.LineBasicMaterial({
      color: 0xfff0aa,
      transparent: true,
      opacity: 0.8,
      linewidth: 2
    });

    const points = [start, end];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geo, mat);
    
    this.scene.add(line);
    this.tracers.push({
      mesh: line,
      age: 0
    });
  }

  createSparks(point, normal) {
    const particleCount = 6;
    const geo = new THREE.BoxGeometry(0.04, 0.04, 0.04);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb700 });

    for (let i = 0; i < particleCount; i++) {
      const spark = new THREE.Mesh(geo, mat);
      spark.position.copy(point);
      this.scene.add(spark);

      // Random bounce velocity along the surface normal
      const velocity = new THREE.Vector3()
        .copy(normal)
        .multiplyScalar(3 + Math.random() * 4)
        .add(new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 2
        ));

      this.sparks.push({
        mesh: spark,
        velocity: velocity,
        age: 0
      });
    }
  }

  castFireRay(spreadAmount) {
    // 1. Get gun barrel position in world coordinates
    const barrelPos = new THREE.Vector3(0, 0.04, -this.current.barrelLength - 0.2);
    barrelPos.applyMatrix4(this.visualMesh.matrixWorld);

    // 2. Compute raycast direction from camera center, modified by recoil and random spread
    const raycaster = new THREE.Raycaster();
    raycaster.far = 200;
    
    // Spread offset
    const randomSpreadX = (Math.random() - 0.5) * spreadAmount;
    const randomSpreadY = (Math.random() - 0.5) * spreadAmount;

    // Apply recoil to view angle + random spread
    const finalDirOffset = new THREE.Vector2(
      randomSpreadX - this.recoilOffset.x,
      randomSpreadY + this.recoilOffset.y
    );

    raycaster.setFromCamera(finalDirOffset, this.camera);

    // Compute a far endpoint for tracer (200 units away in shoot direction)
    const farPoint = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 200);
    
    return {
      origin: barrelPos,
      farPoint: farPoint,
      direction: raycaster.ray.direction,
      raycaster: raycaster,
      spreadOffset: finalDirOffset
    };
  }

  addAmmoToReserve(amount) {
    this.state.reserve = Math.min(this.current.reserveMax, this.state.reserve + amount);
  }
}
