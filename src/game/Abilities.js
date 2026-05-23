import * as THREE from 'three';
import { audio } from './Audio.js';

export class AbilitiesManager {
  constructor(scene, camera, gameMap) {
    this.scene = scene;
    this.camera = camera;
    this.gameMap = gameMap;

    // Abilities configuration
    this.abilities = {
      smoke: {
        key: 'Q',
        charges: 2,
        maxCharges: 2,
        price: 100,
        name: 'BRIMSTONE DUMAN'
      },
      dash: {
        key: 'E',
        charges: 1,
        maxCharges: 1,
        price: 150,
        name: 'JETT RÜZGAR'
      },
      wall: {
        key: 'C',
        charges: 1,
        maxCharges: 1,
        price: 200,
        name: 'SAGE BARİYER'
      }
    };

    // Active entities in 3D world
    this.activeSmokes = [];
    this.activeWalls = [];
    
    // Sage Wall Preview Mesh
    this.previewWallGroup = new THREE.Group();
    this.scene.add(this.previewWallGroup);
    this.previewActive = false;
    this.buildWallPreviewMesh();
  }

  buildWallPreviewMesh() {
    const geo = new THREE.BoxGeometry(3, 4, 3);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00ffcc,
      wireframe: true,
      transparent: true,
      opacity: 0.6
    });

    // 3 segments
    for (let i = -1; i <= 1; i++) {
      const seg = new THREE.Mesh(geo, mat);
      seg.position.set(i * 3, 2, 0);
      this.previewWallGroup.add(seg);
    }
    
    this.previewWallGroup.visible = false;
  }

  update(dt, playerPos, playerDir) {
    const now = Date.now();

    // 1. Update Preview Wall position if placing state is active
    if (this.previewActive) {
      const raycastPoint = this.getPlacingPoint();
      if (raycastPoint) {
        this.previewWallGroup.position.copy(raycastPoint);
        // Rotate wall perpendicular to player look direction
        const angle = Math.atan2(playerDir.x, playerDir.z) + Math.PI / 2;
        this.previewWallGroup.rotation.y = angle;
        this.previewWallGroup.visible = true;
      } else {
        this.previewWallGroup.visible = false;
      }
    } else {
      this.previewWallGroup.visible = false;
    }

    // 2. Update active smokes (lifespan & scaling)
    for (let i = this.activeSmokes.length - 1; i >= 0; i--) {
      const smoke = this.activeSmokes[i];
      const elapsed = (now - smoke.spawnTime) / 1000;

      if (elapsed > 12) { // 12 seconds smoke duration
        // Fade out & scale down
        const progress = (elapsed - 12) / 1.0; // 1s fadeout
        if (progress >= 1) {
          this.scene.remove(smoke.mesh);
          this.activeSmokes.splice(i, 1);
        } else {
          smoke.mesh.scale.setScalar((1 - progress) * 5);
          smoke.mesh.material.opacity = (1 - progress) * 0.7;
        }
      } else if (elapsed < 0.6) {
        // Grow on spawn
        const progress = elapsed / 0.6;
        smoke.mesh.scale.setScalar(progress * 5);
        smoke.mesh.material.opacity = progress * 0.7;
      }
    }

    // 3. Update active Sage walls (melting)
    for (let i = this.activeWalls.length - 1; i >= 0; i--) {
      const wall = this.activeWalls[i];
      const elapsed = (now - wall.spawnTime) / 1000;

      if (elapsed > 15) { // 15 seconds wall duration
        const progress = (elapsed - 15) / 1.5; // 1.5s melt down
        if (progress >= 1) {
          // Remove colliders from game map
          wall.colliders.forEach(box => {
            const index = this.gameMap.colliders.indexOf(box);
            if (index !== -1) this.gameMap.colliders.splice(index, 1);
          });
          // Remove meshes
          wall.meshes.forEach(m => this.scene.remove(m));
          this.activeWalls.splice(i, 1);
        } else {
          // Melt down: scale Y down
          wall.meshes.forEach((mesh, segIndex) => {
            mesh.scale.y = 1 - progress;
            mesh.position.y = (1 - progress) * 2; // Keep floor alignment
            // Recompute bounding box
            mesh.geometry.computeBoundingBox();
            wall.colliders[segIndex].setFromObject(mesh);
          });
        }
      }
    }
  }

  // Get coordinate on floor where player looks
  getPlacingPoint() {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    
    // Intersect floor or walls
    const intersects = raycaster.intersectObjects(this.gameMap.visualMeshes.concat(this.scene.children.filter(c => c.type === "Mesh" && c.geometry.type === "PlaneGeometry")));
    
    // Filter out preview meshes
    const valid = intersects.filter(hit => {
      return !this.previewWallGroup.getObjectById(hit.object.id);
    });

    if (valid.length > 0) {
      const hit = valid[0];
      // Limit placement range to 15 units
      if (hit.distance <= 15) {
        return hit.point;
      }
    }
    
    // Fallback vector in front of camera
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0; // lock to horizontal plane
    dir.normalize();
    
    const eye = new THREE.Vector3();
    this.camera.getWorldPosition(eye);
    eye.y = 0.1;
    
    return eye.addScaledVector(dir, 8);
  }

  useSmoke() {
    if (this.abilities.smoke.charges <= 0) return false;
    
    const target = this.getPlacingPoint();
    if (!target) return false;

    this.abilities.smoke.charges--;

    // Create 3D smoke sphere
    const geo = new THREE.SphereGeometry(1, 16, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x1f2630,
      transparent: true,
      opacity: 0, // grows and fades in update
      depthWrite: false
    });
    
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(target);
    mesh.position.y = 2.5; // center the sphere height
    this.scene.add(mesh);

    this.activeSmokes.push({
      mesh: mesh,
      center: mesh.position.clone(),
      radius: 5.0,
      spawnTime: Date.now()
    });

    audio.playSmoke();
    this.previewActive = false;
    return true;
  }

  useDash(moveVector) {
    if (this.abilities.dash.charges <= 0) return false;
    this.abilities.dash.charges--;

    audio.playDash();

    // Trigger visual camera warp (FOV stretch)
    const originalFov = this.camera.fov;
    this.camera.fov = 92;
    this.camera.updateProjectionMatrix();

    // Lerp FOV back in main game updates
    this.previewActive = false;
    return {
      dashActive: true,
      originalFov: originalFov
    };
  }

  startWallPlacement() {
    if (this.abilities.wall.charges <= 0) return false;
    this.previewActive = !this.previewActive;
    return this.previewActive;
  }

  confirmWallPlacement(playerDir) {
    if (!this.previewActive || this.abilities.wall.charges <= 0) return false;
    
    const target = this.getPlacingPoint();
    if (!target) {
      this.previewActive = false;
      return false;
    }

    this.abilities.wall.charges--;
    this.previewActive = false;

    // Create solid ice boxes
    const geo = new THREE.BoxGeometry(3, 4, 3);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x7be2ff,
      roughness: 0.2,
      metalness: 0.6,
      transparent: true,
      opacity: 0.85
    });

    const angle = Math.atan2(playerDir.x, playerDir.z) + Math.PI / 2;
    const meshes = [];
    const colliders = [];

    // Spawn 3 icy wall segment meshes
    for (let i = -1; i <= 1; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      
      // Calculate rotated positions
      const offset = new THREE.Vector3(i * 3, 2, 0);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      
      mesh.position.copy(target).add(offset);
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      meshes.push(mesh);

      // Add Box3 collider to the Map collider list for physics
      mesh.geometry.computeBoundingBox();
      const box = new THREE.Box3().setFromObject(mesh);
      this.gameMap.colliders.push(box);
      colliders.push(box);
    }

    this.activeWalls.push({
      meshes: meshes,
      colliders: colliders,
      spawnTime: Date.now()
    });

    audio.playSageWall();
    return true;
  }

  // Check if a direct line between A and B is blocked by Brimstone Smoke
  checkSightBlockedBySmoke(pointA, pointB) {
    const line = new THREE.Line3(pointA, pointB);
    const closestPoint = new THREE.Vector3();

    for (let i = 0; i < this.activeSmokes.length; i++) {
      const smoke = this.activeSmokes[i];
      // Only block when fully expanded (0.4s+ since spawn)
      if (Date.now() - smoke.spawnTime < 400) continue;

      line.closestPointToPoint(smoke.center, true, closestPoint);
      const dist = closestPoint.distanceTo(smoke.center);
      if (dist <= smoke.radius * 0.9) {
        return true; // Line of sight passes through smoke sphere!
      }
    }
    return false;
  }

  buyAbility(type) {
    const ability = this.abilities[type];
    if (ability && ability.charges < ability.maxCharges) {
      ability.charges++;
      return true;
    }
    return false;
  }

  resetCharges() {
    this.abilities.smoke.charges = this.abilities.smoke.maxCharges;
    this.abilities.dash.charges = this.abilities.dash.maxCharges;
    this.abilities.wall.charges = this.abilities.wall.maxCharges;
    this.previewActive = false;
  }
}
