import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Oyuncu listesi
const players = {};

io.on('connection', (socket) => {
  console.log('Bir oyuncu bağlandı:', socket.id);

  // Yeni oyuncuyu listeye ekle
  players[socket.id] = {
    id: socket.id,
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    hp: 100,
    isDead: false
  };

  // Yeni bağlanan oyuncuya mevcut oyuncuları gönder
  socket.emit('currentPlayers', players);

  // Diğer tüm oyunculara yeni oyuncuyu bildir
  socket.broadcast.emit('newPlayer', players[socket.id]);

  // Oyuncu hareketini/dönüşünü dinle ve yayınla
  socket.on('playerMovement', (movementData) => {
    if (players[socket.id]) {
      players[socket.id].x = movementData.x;
      players[socket.id].y = movementData.y;
      players[socket.id].z = movementData.z;
      players[socket.id].rotationY = movementData.rotationY;
      
      // Diğer oyunculara bu güncellmeyi gönder (performans için sadece değişenleri de gönderebilirdik, şimdilik hepsini gönderiyoruz)
      socket.broadcast.emit('playerMoved', players[socket.id]);
    }
  });

  // Oyuncu ateş ettiğinde
  socket.on('shoot', (shootData) => {
    // shootData içinde: origin, farPoint vs. olabilir
    shootData.playerId = socket.id;
    socket.broadcast.emit('playerShot', shootData);
  });
  
  // Vurulma (Hasar) Olayı
  socket.on('playerHit', (hitData) => {
    // hitData: targetId, damage, isHeadshot
    const target = players[hitData.targetId];
    if (target && !target.isDead) {
      target.hp -= hitData.damage;
      if (target.hp <= 0) {
        target.hp = 0;
        target.isDead = true;
        
        // Öldürme bildirimini yayınla
        io.emit('playerKilled', {
          victimId: hitData.targetId,
          killerId: socket.id,
          weaponName: hitData.weaponName,
          isHeadshot: hitData.isHeadshot
        });
      }
      
      // Hedefe canının azaldığını bildir
      io.emit('updateHp', { id: target.id, hp: target.hp, isDead: target.isDead });
    }
  });

  // Oyuncu koptuğunda
  socket.on('disconnect', () => {
    console.log('Oyuncu ayrıldı:', socket.id);
    delete players[socket.id];
    io.emit('playerDisconnected', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Socket.io Server listening on port ${PORT}`);
});
