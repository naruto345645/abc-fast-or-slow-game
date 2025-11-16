const socket = io();

const $ = (id) => document.getElementById(id);
const join = $('join'), lobby = $('lobby'), round = $('round'), results = $('results');
const errorMsg = $('error'), playersEl = $('players'), codeEl = $('code');
const hostPanel = $('hostPanel'), letterEl = $('letter'), catsEl = $('categories'), secEl = $('seconds');

let currentCode = null;
let isHost = false;

$('joinBtn').onclick = () => {
  const name = $('name').value.trim();
  const code = $('roomCode').value.trim().toUpperCase();
  if (!name) return errorMsg.textContent = 'Enter your name';
  if (code) {
    socket.emit('joinRoom', { code, name });
  } else {
    socket.emit('createRoom', { name });
  }
};

socket.on('errorMsg', (msg) => { errorMsg.textContent = msg; });

socket.on('role', ({ role }) => {
  isHost = role === 'host';
  hostPanel.style.display = isHost ? 'block' : 'none';
});

socket.on('roomUpdate', ({ code, players }) => {
  currentCode = code;
  codeEl.textContent = code;
  join.style.display = 'none';
  results.style.display = 'none';
  round.style.display = 'none';
  lobby.style.display = 'block';
  playersEl.innerHTML = '';
  for (const [id, p] of Object.entries(players)) {
    const li = document.createElement('li');
    li.textContent = `${p.name} — ${p.score}`;
    playersEl.appendChild(li);
  }
});

$('startRound').onclick = () => {
  const letter = letterEl.value.trim().toUpperCase();
  const categories = catsEl.value.split(',').map(c => c.trim()).filter(Boolean);
  const seconds = parseInt(secEl.value, 10) || 60;
  if (!letter || !/^[A-Z]$/.test(letter)) return alert('Enter a single letter A-Z');
  if (categories.length === 0) return alert('Add at least one category');
  socket.emit('startRound', { code: currentCode, letter, categories, roundSeconds: seconds });
};

socket.on('roundStart', ({ letter, categories }) => {
  lobby.style.display = 'none';
  results.style.display = 'none';
  round.style.display = 'block';
  $('roundLetter').textContent = letter;
  $('roundCats').textContent = categories.join(', ');
  const answersDiv = $('answers');
  answersDiv.innerHTML = '';
  categories.forEach(cat => {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <label>${cat}: <input data-cat="${cat}" placeholder="${cat} starting with ${letter}"></label>
    `;
    answersDiv.appendChild(wrap);
  });
});

$('submit').onclick = () => {
  const inputs = [...document.querySelectorAll('#answers input')];
  const answers = {};
  inputs.forEach(i => answers[i.dataset.cat] = i.value);
  socket.emit('submitAnswers', { code: currentCode, answers });
  alert('Submitted!');
};

socket.on('playerSubmitted', ({ playerId }) => {
  // Optional UI feedback: someone submitted
});

$('endRound').onclick = () => {
  if (!isHost) return alert('Only host can end the round');
  socket.emit('endRound', { code: currentCode });
};

socket.on('roundEnd', ({ submissions, players }) => {
  round.style.display = 'none';
  results.style.display = 'block';
  const cont = $('submissions');
  cont.innerHTML = '';
  submissions.forEach(s => {
    const div = document.createElement('div');
    const entries = Object.entries(s.answers || {}).map(([k,v]) => `<li><strong>${k}:</strong> ${v || '(blank)'}</li>`).join('');
    div.innerHTML = `<h4>${s.name}</h4><ul>${entries}</ul>`;
    cont.appendChild(div);
  });
});
