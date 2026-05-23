import * as THREE from 'three';

export class GameMap {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // Array of THREE.Box3 for player/bot collisions
    this.visualMeshes = []; // Keep track of meshes for collision checks if needed
    
    // Spawn points
    this.attackerSpawn = new THREE.Vector3(0, 0.1, 40);
    this.defenderSpawn = new THREE.Vector3(0, 0.1, -40);
    
    // Spike sites
    this.siteA = {
      center: new THREE.Vector3(-25, 0.1, -15),
      radius: 6,
      name: 'A'
    };
    
    this.siteB = {
      center: new THREE.Vector3(25, 0.1, -15),
      radius: 6,
      name: 'B'
    };

    this.createMaterials();
    this.buildMap();
  }

  createMaterials() {
    // Generate procedurally grid textures for wow effect
    this.gridTexture = this.generateGridTexture('#1a2634', '#0d131a', 64);
    this.crateTexture = this.generateGridTexture('#3a4a58', '#25303c', 32);

    this.floorMaterial = new THREE.MeshStandardMaterial({
      map: this.gridTexture,
      roughness: 0.8,
      metalness: 0.2
    });

    this.wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x1f2e3d,
      roughness: 0.6,
      metalness: 0.4
    });

    this.crateMaterial = new THREE.MeshStandardMaterial({
      map: this.crateTexture,
      roughness: 0.7,
      metalness: 0.3
    });

    this.siteAMaterial = new THREE.MeshBasicMaterial({
      color: 0xff4655,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide
    });

    this.siteBMaterial = new THREE.MeshBasicMaterial({
      color: 0x00e1ff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide
    });
  }

  generateGridTexture(color1, color2, size) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Fill background
    ctx.fillStyle = color2;
    ctx.fillRect(0, 0, size, size);

    // Draw grid border
    ctx.strokeStyle = color1;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    // Add a glowing tech-like inner dot or crosshair pattern
    ctx.fillStyle = color1;
    ctx.fillRect(size / 2 - 1, size / 2 - 1, 2, 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  buildMap() {
    // 1. FLOOR (120 x 120 area)
    const floorGeo = new THREE.PlaneGeometry(120, 120);
    this.floorMaterial.map.repeat.set(60, 60);
    const floor = new THREE.Mesh(floorGeo, this.floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // 2. OUTER BOUNDARY WALLS (Sky barrier height: 10)
    // Front wall
    this.createWall(new THREE.Vector3(0, 5, -60), new THREE.Vector3(120, 10, 2));
    // Back wall
    this.createWall(new THREE.Vector3(0, 5, 60), new THREE.Vector3(120, 10, 2));
    // Left wall
    this.createWall(new THREE.Vector3(-60, 5, 0), new THREE.Vector3(2, 10, 120));
    // Right wall
    this.createWall(new THREE.Vector3(60, 5, 0), new THREE.Vector3(2, 10, 120));

    // 3. INTERNAL STRUCTURES (MAZE / TACTICAL CORRIDORS)
    // Center divider (Attacker to site paths)
    this.createWall(new THREE.Vector3(0, 5, 15), new THREE.Vector3(30, 10, 4));
    this.createWall(new THREE.Vector3(-25, 5, 20), new THREE.Vector3(4, 10, 30));
    this.createWall(new THREE.Vector3(25, 5, 20), new THREE.Vector3(4, 10, 30));

    // Mid area walls
    this.createWall(new THREE.Vector3(0, 5, -15), new THREE.Vector3(20, 10, 4));
    this.createWall(new THREE.Vector3(-10, 5, -5), new THREE.Vector3(4, 10, 20));
    this.createWall(new THREE.Vector3(10, 5, -5), new THREE.Vector3(4, 10, 20));

    // Site A structure
    this.createWall(new THREE.Vector3(-40, 5, -25), new THREE.Vector3(20, 10, 4));
    this.createWall(new THREE.Vector3(-20, 5, -35), new THREE.Vector3(4, 10, 20));

    // Site B structure
    this.createWall(new THREE.Vector3(40, 5, -25), new THREE.Vector3(20, 10, 4));
    this.createWall(new THREE.Vector3(20, 5, -35), new THREE.Vector3(4, 10, 20));

    // 4. CRATES & COVER (Spike sites & paths)
    // Center crates
    this.createCrate(new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(3, 3, 3));
    this.createCrate(new THREE.Vector3(-15, 1, 5), new THREE.Vector3(2, 2, 2));
    this.createCrate(new THREE.Vector3(15, 1, 5), new THREE.Vector3(2, 2, 2));

    // Site A cover
    this.createCrate(new THREE.Vector3(-25, 1.5, -15), new THREE.Vector3(3, 3, 3)); // Main crate in center of A
    this.createCrate(new THREE.Vector3(-25, 1, -12), new THREE.Vector3(2, 2, 2));
    this.createCrate(new THREE.Vector3(-28, 1, -15), new THREE.Vector3(2, 2, 2));

    // Site B cover
    this.createCrate(new THREE.Vector3(25, 1.5, -15), new THREE.Vector3(3, 3, 3)); // Main crate in center of B
    this.createCrate(new THREE.Vector3(25, 1, -12), new THREE.Vector3(2, 2, 2));
    this.createCrate(new THREE.Vector3(28, 1, -15), new THREE.Vector3(2, 2, 2));

    // 5. VISUAL SITE INDICATORS (Decals on floor)
    const siteAGeo = new THREE.RingGeometry(0.1, this.siteA.radius, 32);
    const siteAMesh = new THREE.Mesh(siteAGeo, this.siteAMaterial);
    siteAMesh.rotation.x = -Math.PI / 2;
    siteAMesh.position.copy(this.siteA.center);
    siteAMesh.position.y = 0.02; // Slightly above floor to prevent z-fighting
    this.scene.add(siteAMesh);

    const siteBGeo = new THREE.RingGeometry(0.1, this.siteB.radius, 32);
    const siteBMesh = new THREE.Mesh(siteBGeo, this.siteBMaterial);
    siteBMesh.rotation.x = -Math.PI / 2;
    siteBMesh.position.copy(this.siteB.center);
    siteBMesh.position.y = 0.02;
    this.scene.add(siteBMesh);

    // Site labels (3D Floating Neon Letters)
    this.createSiteLabel('A', new THREE.Vector3(-25, 6, -15), 0xff4655);
    this.createSiteLabel('B', new THREE.Vector3(25, 6, -15), 0x00e1ff);
  }

  createWall(position, size) {
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const mesh = new THREE.Mesh(geo, this.wallMaterial);
    mesh.position.copy(position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Compute bounding box for collisions
    mesh.geometry.computeBoundingBox();
    const box = new THREE.Box3().setFromObject(mesh);
    this.colliders.push(box);
    this.visualMeshes.push(mesh);
  }

  createCrate(position, size) {
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const mesh = new THREE.Mesh(geo, this.crateMaterial);
    mesh.position.copy(position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Compute bounding box for collisions
    mesh.geometry.computeBoundingBox();
    const box = new THREE.Box3().setFromObject(mesh);
    this.colliders.push(box);
    this.visualMeshes.push(mesh);
  }

  createSiteLabel(text, position, color) {
    // Generate text canvas texture
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = '900 80px Outfit, Arial';
    ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      color: 0xffffff
    });

    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.set(6, 6, 1);
    this.scene.add(sprite);
  }

  // Check if a point is inside Site A or Site B
  checkSpikeZone(position) {
    const pos2D = new THREE.Vector3(position.x, 0.1, position.z);
    
    const distA = pos2D.distanceTo(this.siteA.center);
    if (distA <= this.siteA.radius) return 'A';
    
    const distB = pos2D.distanceTo(this.siteB.center);
    if (distB <= this.siteB.radius) return 'B';
    
    return null;
  }

  // Simple collision resolving helper
  checkCollision(position, radius = 0.8) {
    const playerBox = new THREE.Box3(
      new THREE.Vector3(position.x - radius, 0, position.z - radius),
      new THREE.Vector3(position.x + radius, 2, position.z + radius)
    );

    for (let i = 0; i < this.colliders.length; i++) {
      const collider = this.colliders[i];
      if (playerBox.intersectsBox(collider)) {
        return {
          collision: true,
          collider: collider
        };
      }
    }

    return { collision: false };
  }

  // Resolve collision by moving object along normals of collider box
  resolveCollision(position, oldPosition, radius = 0.8) {
    const collisionResult = this.checkCollision(position, radius);
    if (!collisionResult.collision) return position;

    const collider = collisionResult.collider;
    const resolved = position.clone();

    // Check overlaps on X and Z axis
    const overlapX = Math.min(resolved.x + radius - collider.min.x, collider.max.x - (resolved.x - radius));
    const overlapZ = Math.min(resolved.z + radius - collider.min.z, collider.max.z - (resolved.z - radius));

    // Push back on the axis with the smallest overlap
    if (overlapX < overlapZ) {
      if (oldPosition.x < resolved.x) {
        resolved.x -= overlapX;
      } else {
        resolved.x += overlapX;
      }
    } else {
      if (oldPosition.z < resolved.z) {
        resolved.z -= overlapZ;
      } else {
        resolved.z += overlapZ;
      }
    }

    // Double check collisions after adjustment
    const doubleCheck = this.checkCollision(resolved, radius);
    if (doubleCheck.collision) {
      // If still colliding, revert to old position entirely on that frame
      return oldPosition.clone();
    }

    return resolved;
  }
}
