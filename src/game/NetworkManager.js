import * as THREE from 'three';
import { io } from 'socket.io-client';

export class NetworkManager {
  constructor(scene, ui, weaponsManager) {
    this.scene = scene;
    this.ui = ui;
    this.weaponsManager = weaponsManager;
    this.socket = null;
    this.players = {}; // Other players
    
    // Yükseklik offseti, Player'ın kamera yüksekliği ve mesh merkezini ayarlamak için
    this.playerHeightOffset = 0.8;
  }

  connect(onConnected) {
    // 3000 portuna bağlan
    this.socket = io('http://localhost:3000');
    
    this.socket.on('connect', () => {
      console.log('Sunucuya bağlandı:', this.socket.id);
      if (onConnected) onConnected(this.socket.id);
    });

    this.socket.on('currentPlayers', (players) => {
      Object.keys(players).forEach(id => {
        if (id !== this.socket.id) {
          this.addPlayer(players[id]);
        }
      });
    });

    this.socket.on('newPlayer', (playerInfo) => {
      this.addPlayer(playerInfo);
    });

    this.socket.on('playerMoved', (playerInfo) => {
      if (this.players[playerInfo.id]) {
        this.players[playerInfo.id].meshGroup.position.set(playerInfo.x, playerInfo.y, playerInfo.z);
        // Rotation (sadece Y ekseninde döndürüyoruz, yani sağ/sol bakma)
        this.players[playerInfo.id].meshGroup.rotation.y = playerInfo.rotationY;
      }
    });
    
    this.socket.on('playerShot', (shootData) => {
      // Başka bir oyuncu ateş etti
      if (this.players[shootData.playerId]) {
        const origin = new THREE.Vector3().copy(shootData.origin);
        const farPoint = new THREE.Vector3().copy(shootData.farPoint);
        
        // Mermi izi çiz (Silah yöneticisini kullanarak)
        if (this.weaponsManager) {
           this.weaponsManager.createTracer(origin, farPoint);
        }
        
        // TODO: Silah sesi çal (oyuncunun konumundan)
      }
    });

    this.socket.on('playerDisconnected', (playerId) => {
      this.removePlayer(playerId);
    });
    
    this.socket.on('updateHp', (data) => {
      if (data.id === this.socket.id) {
        // Bu biziz, canımızı güncellememiz lazım (Player.js bunu dinlemeli)
        document.dispatchEvent(new CustomEvent('networkHpUpdate', { detail: data }));
      } else if (this.players[data.id]) {
        this.players[data.id].hp = data.hp;
        if (data.isDead) {
          this.players[data.id].meshGroup.visible = false; // Ölen oyuncuyu gizle (veya yatır)
        }
      }
    });
    
    this.socket.on('playerKilled', (data) => {
      let killerName = data.killerId === this.socket.id ? "Sen" : "Düşman";
      let victimName = data.victimId === this.socket.id ? "Sen" : "Düşman";
      this.ui.addToKillFeed(killerName, victimName, data.weaponName, data.isHeadshot);
    });
  }

  addPlayer(playerInfo) {
    if (this.players[playerInfo.id]) return;

    // Oyuncu modeli oluştur (Şimdilik Bot gibi basit bir silindir + kafa)
    const group = new THREE.Group();
    group.position.set(playerInfo.x, playerInfo.y, playerInfo.z);
    group.rotation.y = playerInfo.rotationY;

    // Gövde (Kırmızımsı renk ki düşman olduğu belli olsun)
    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.4, 16);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xaa2222 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.7; // Ortası 0.7'de
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Kafa
    const headGeo = new THREE.SphereGeometry(0.25, 16, 16);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffcccc });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.6; // Boy 1.4, kafa üstte
    head.castShadow = true;
    group.add(head);
    
    // Göz (Baktığı yönü anlamak için vizör)
    const visorGeo = new THREE.BoxGeometry(0.4, 0.1, 0.2);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.6, -0.2); // Yüzü -Z yönüne bakıyor
    group.add(visor);

    // Hitbox nesnelerine referans ekleyelim ki Game.js'te vurulma kontrolü yapabilelim
    body.userData = { isPlayer: true, id: playerInfo.id, isHead: false };
    head.userData = { isPlayer: true, id: playerInfo.id, isHead: true };
    visor.userData = { isPlayer: true, id: playerInfo.id, isHead: true };

    this.scene.add(group);

    this.players[playerInfo.id] = {
      id: playerInfo.id,
      meshGroup: group,
      hp: playerInfo.hp
    };
  }

  removePlayer(playerId) {
    if (this.players[playerId]) {
      this.scene.remove(this.players[playerId].meshGroup);
      delete this.players[playerId];
    }
  }

  sendMovement(x, y, z, rotationY) {
    if (this.socket) {
      this.socket.emit('playerMovement', { x, y, z, rotationY });
    }
  }
  
  sendShootEvent(origin, farPoint) {
    if (this.socket) {
      this.socket.emit('shoot', { origin, farPoint });
    }
  }
  
  sendHitEvent(targetId, damage, isHeadshot, weaponName) {
     if (this.socket) {
       this.socket.emit('playerHit', { targetId, damage, isHeadshot, weaponName });
     }
  }
}
