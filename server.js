// server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const rooms = {}; // { roomCode: { hostId, players: {socketId: {name}}, state } }

function createRoom() {
  const code = Math.random().toString(36).slice(2, 6).toUpperCase();
  rooms[code] = { hostId: null, players: {}, state: { status: 'lobby' } };
  return code;
}

io.on('connection', (socket) => {
  socket.on('createRoom', ({ name }) => {
    const code = createRoom();
    rooms[code].hostId = socket.id;
    rooms[code].players[socket.id] = { name, score: 0 };
    socket.join(code);
    io.to(code).emit('roomUpdate', { code, players: rooms[code].players });
    socket.emit('role', { role: 'host' });
  });

  socket.on('joinRoom', ({ code, name }) => {
    const room = rooms[code];
    if (!room) return socket.emit('errorMsg', 'Room not found');
    room.players[socket.id] = { name, score: 0 };
    socket.join(code);
    io.to(code).emit('roomUpdate', { code, players: room.players });
  });

  // Example: start a round
  socket.on('startRound', ({ code, letter, categories, roundSeconds }) => {
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    room.state = { status: 'round', letter, categories, deadline: Date.now() + roundSeconds * 1000 };
    io.to(code).emit('roundStart', room.state);
  });

  // Players submit answers
  socket.on('submitAnswers', ({ code, answers }) => {
    const room = rooms[code];
    if (!room || room.state.status !== 'round') return;
    socket.to(code).emit('playerSubmitted', { playerId: socket.id });
    // Store on socket for demo
    socket.data.answers = answers;
  });

  // Host ends round, scores
  socket.on('endRound', ({ code }) => {
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    const submissions = Object.entries(room.players).map(([id, p]) => ({
      id,
      name: p.name,
      answers: io.sockets.sockets.get(id)?.data?.answers || {}
    }));
    // Simple scoring: +1 per non-empty, unique answer
    const categories = room.state.categories || [];
    const tallies = {};
    for (const cat of categories) {
      const map = {};
      submissions.forEach(s => {
        const val = (s.answers?.[cat] || '').trim().toLowerCase();
        if (!val) return;
        map[val] = (map[val] || 0) + 1;
      });
      tallies[cat] = map;
    }
    submissions.forEach(s => {
      let add = 0;
      categories.forEach(cat => {
        const val = (s.answers?.[cat] || '').trim().toLowerCase();
        if (val && tallies[cat][val] === 1) add += 1;
      });
      room.players[s.id].score += add;
    });
    room.state.status = 'lobby';
    io.to(code).emit('roundEnd', { submissions, players: room.players });
    io.to(code).emit('roomUpdate', { code, players: room.players });
  });

  socket.on('disconnect', () => {
    // Remove from any rooms
    for (const [code, room] of Object.entries(rooms)) {
      if (room.players[socket.id]) {
        delete room.players[socket.id];
        io.to(code).emit('roomUpdate', { code, players: room.players });
        if (socket.id === room.hostId) {
          io.to(code).emit('errorMsg', 'Host left. Room closed.');
          delete rooms[code];
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
