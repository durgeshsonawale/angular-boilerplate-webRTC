const SAMPLE_PEERS = [
  { name: 'Aarav', initials: 'AK', muted: false, camOn: true, handRaised: false },
  { name: 'Maya', initials: 'MR', muted: true, camOn: true, handRaised: false },
  { name: 'Liam', initials: 'LC', muted: false, camOn: false, handRaised: true },
];

const state = {
  route: 'home',
  callStatus: 'idle',
  remoteVideoOn: false,
  isAudioEnabled: true,
  isVideoEnabled: true,
  onlineCount: 11,
  waitingCount: 2,
  interests: ['angular', 'webrtc'],
  messages: [],
  rooms: [
    {
      id: 'rm-a1b2',
      topic: 'WebRTC Mesh vs SFU Deep Dive',
      tags: ['webrtc', 'architecture'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'Aarav', initials: 'AK', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'Maya', initials: 'MR', host: false, muted: true, camOn: true, handRaised: false },
      ],
      messages: [
        { sender: 'system', text: 'Aarav created the room (max 4).' },
        { sender: 'Aarav', text: 'Welcome! Testing 4-way peer mesh.', time: '23:40' },
        { sender: 'Maya', text: 'Audio is super crisp.', time: '23:41' },
      ],
    },
    {
      id: 'rm-c3d4',
      topic: 'Angular Signals & FastAPI Q&A',
      tags: ['angular', 'fastapi'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'Liam', initials: 'LC', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'Neha', initials: 'NP', host: false, muted: false, camOn: true, handRaised: false },
        { name: 'Zane', initials: 'ZK', host: false, muted: true, camOn: true, handRaised: true },
      ],
      messages: [{ sender: 'system', text: '3 participants currently chatting.' }],
    },
    {
      id: 'rm-e5f6',
      topic: 'Indie Lo-Fi & Late Night Coding',
      tags: ['music', 'coding'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'Riya', initials: 'RS', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'Dev', initials: 'DK', host: false, muted: false, camOn: true, handRaised: false },
        { name: 'Sam', initials: 'ST', host: false, muted: true, camOn: false, handRaised: false },
        { name: 'Ira', initials: 'IM', host: false, muted: false, camOn: true, handRaised: false },
      ],
      messages: [{ sender: 'system', text: 'Room is at full capacity (4/4).' }],
    },
    {
      id: 'rm-g7h8',
      topic: 'Startup Pitch Practice (2-Min Feedback)',
      tags: ['startups', 'pitch'],
      maxParticipants: 4,
      visibility: 'private',
      participants: [
        { name: 'Kabir', initials: 'KB', host: true, muted: false, camOn: true, handRaised: false },
      ],
      messages: [{ sender: 'system', text: 'Invite-only room ready for speakers.' }],
    },
  ],
  activeRoomId: null,
  roomAudioEnabled: true,
  roomVideoEnabled: true,
  roomScreenSharing: false,
  roomHandRaised: false,
};

const views = {
  home: document.getElementById('view-home'),
  chat: document.getElementById('view-chat'),
  rooms: document.getElementById('view-rooms'),
  about: document.getElementById('view-about'),
};

function navigate(route) {
  state.route = route;
  Object.entries(views).forEach(([key, el]) => {
    el.classList.toggle('is-hidden', key !== route);
  });
  document.querySelectorAll('.navbar__links a').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === route);
  });
  document.querySelectorAll('[data-proto-route]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.protoRoute === route);
  });
  render();
}

function setCallStatus(nextStatus) {
  state.callStatus = nextStatus;
  if (nextStatus === 'searching') {
    state.remoteVideoOn = false;
    state.messages = [{ sender: 'system', text: 'Looking for a random peer to connect with...' }];
  } else if (nextStatus === 'connected') {
    state.remoteVideoOn = true;
    state.messages = [
      { sender: 'system', text: `Shared interests: ${state.interests.join(', ') || 'none'}.` },
      { sender: 'stranger', text: 'Hey! Testing the glassy WebRTC prototype.', time: '16:40' },
      { sender: 'me', text: 'Looks super clean!', time: '16:41' },
    ];
  } else if (nextStatus === 'disconnected') {
    state.remoteVideoOn = false;
    state.messages = [...state.messages, { sender: 'system', text: 'You disconnected from the chat.' }];
  }
  render();
}

function renderStage() {
  const pill = document.getElementById('stage-status-pill');
  const label = document.getElementById('stage-status-label');
  const sharedPill = document.getElementById('stage-shared-pill');
  const placeholder = document.getElementById('stage-placeholder');
  const remoteVideo = document.getElementById('mock-remote-video');

  pill.className = `status-pill status-pill--${state.callStatus}`;
  const labels = {
    idle: 'Ready to connect',
    searching: 'Searching for a stranger...',
    connected: 'Connected · P2P',
    disconnected: 'Chat ended',
  };
  label.textContent = labels[state.callStatus];

  const showRemote = state.callStatus === 'connected' && state.remoteVideoOn;
  remoteVideo.classList.toggle('is-hidden', !showRemote);
  placeholder.classList.toggle('is-hidden', showRemote);

  const showShared = state.callStatus === 'connected' && state.interests.length > 0;
  sharedPill.classList.toggle('is-hidden', !showShared);
  sharedPill.textContent = showShared ? `Shared: ${state.interests.join(', ')}` : '';

  if (state.callStatus === 'idle') {
    placeholder.innerHTML = `
      <div class="placeholder-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4Z" />
          <rect x="3" y="6" width="12" height="12" rx="2" />
        </svg>
      </div>
      <h2>Ready to Meet Someone New</h2>
      <p>Check your camera preview and press <strong>Start</strong> to begin random P2P matching.</p>
    `;
  } else if (state.callStatus === 'searching') {
    placeholder.innerHTML = `
      <div class="radar" aria-hidden="true">
        <span class="radar__ring"></span>
        <span class="radar__core"></span>
      </div>
      <h2>Looking for a Stranger...</h2>
      <p>Pairing you with an available peer over WebRTC signaling.</p>
    `;
  } else if (state.callStatus === 'connected') {
    placeholder.innerHTML = `
      <div class="peer-avatar" aria-hidden="true">P2P</div>
      <h2>Connected to Stranger</h2>
      <p>Connected via WebRTC signaling. Waiting for the remote video track (or your peer has their camera turned off).</p>
    `;
  } else {
    placeholder.innerHTML = `
      <div class="placeholder-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M9 15s1.5-2 3-2 3 2 3 2M9 9h.01M15 9h.01" />
        </svg>
      </div>
      <h2>Stranger Disconnected</h2>
      <p>Press <strong>Next</strong> to match with someone else, or adjust your interests below.</p>
    `;
  }

  document.getElementById('mock-local-video').classList.toggle('is-hidden', !state.isVideoEnabled);
  document.getElementById('local-off-fallback').classList.toggle('is-hidden', state.isVideoEnabled);
  document.getElementById('local-muted-badge').classList.toggle('is-hidden', state.isAudioEnabled);
}

function renderControlsAndChat() {
  const startBtn = document.getElementById('btn-start-next');
  const stopBtn = document.getElementById('btn-stop');
  const muteBtn = document.getElementById('btn-mute');
  const camBtn = document.getElementById('btn-cam');

  startBtn.textContent =
    state.callStatus === 'searching'
      ? 'Searching...'
      : state.callStatus === 'connected'
        ? 'Next Stranger'
        : 'Start Chat';
  startBtn.disabled = state.callStatus === 'searching';
  stopBtn.disabled = state.callStatus !== 'searching' && state.callStatus !== 'connected';

  muteBtn.textContent = state.isAudioEnabled ? 'Mute Mic' : 'Unmute Mic';
  muteBtn.classList.toggle('is-off', !state.isAudioEnabled);
  camBtn.textContent = state.isVideoEnabled ? 'Camera Off' : 'Camera On';
  camBtn.classList.toggle('is-off', !state.isVideoEnabled);

  document.getElementById('tag-list').innerHTML = state.interests
    .map(
      (tag) => `
      <li class="tag-chip">
        <span>#${tag}</span>
        <button type="button" class="tag-chip__remove" data-remove-tag="${tag}">×</button>
      </li>`
    )
    .join('');

  document.getElementById('chat-subtitle').textContent =
    state.callStatus === 'connected'
      ? 'Talking to Stranger'
      : state.callStatus === 'searching'
        ? 'Waiting for match...'
        : 'Not in a call';

  const feed = document.getElementById('chat-feed');
  if (state.messages.length === 0) {
    feed.innerHTML = `
      <div class="chat-empty">
        <p>Messages appear here once you connect with someone.</p>
        <span>Be respectful and never share sensitive personal info.</span>
      </div>`;
  } else {
    feed.innerHTML = state.messages
      .map((m) =>
        m.sender === 'system'
          ? `<div class="msg-system">${m.text}</div>`
          : `<div class="msg-row ${m.sender === 'me' ? 'msg-row--me' : ''}">
               <div class="msg-bubble ${m.sender === 'me' ? 'msg-bubble--me' : ''}">
                 <p class="msg-bubble__text">${m.text}</p>
                 <span class="msg-bubble__meta">${m.sender === 'me' ? 'You' : 'Stranger'} · ${m.time || 'Now'}</span>
               </div>
             </div>`
      )
      .join('');
    feed.scrollTop = feed.scrollHeight;
  }

  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send-btn');
  const connected = state.callStatus === 'connected';
  chatInput.disabled = !connected;
  chatInput.placeholder = connected ? 'Type a message...' : 'Connect to a stranger to chat';
  sendBtn.disabled = !connected;
}

function getActiveRoom() {
  return state.rooms.find((r) => r.id === state.activeRoomId) || null;
}

function renderRooms() {
  const lobbyEl = document.getElementById('rooms-lobby-view');
  const activeEl = document.getElementById('rooms-active-view');
  const activeRoom = getActiveRoom();

  lobbyEl.classList.toggle('is-hidden', Boolean(activeRoom));
  activeEl.classList.toggle('is-hidden', !activeRoom);

  document.getElementById('rooms-active-count').textContent = `${state.rooms.length} active rooms`;

  if (!activeRoom) {
    document.getElementById('rooms-grid').innerHTML = state.rooms
      .map((room) => {
        const count = room.participants.length;
        const isFull = count >= room.maxParticipants;
        const avatars = room.participants
          .map((p) => `<span class="avatar-dot" title="${p.name}">${p.initials}</span>`)
          .join('');
        const tagsHtml = room.tags.map((t) => `<span class="tag-chip">#${t}</span>`).join('');
        return `
          <article class="glass-card room-card">
            <div>
              <div class="room-card__top">
                <h2 class="room-card__title">${room.topic}</h2>
                <span class="seat-pill ${isFull ? 'seat-pill--full' : ''}">
                  ${count} / ${room.maxParticipants} ${isFull ? 'Full' : 'seats'}
                </span>
              </div>
              <div class="tag-list">${tagsHtml}</div>
            </div>
            <div class="room-card__meta">
              <div class="avatar-stack">${avatars}</div>
              <span>${room.visibility === 'private' ? 'Invite Only' : 'Public Room'}</span>
            </div>
            <button
              type="button"
              class="btn ${isFull ? 'btn--secondary' : 'btn--primary'}"
              data-join-room="${room.id}"
              ${isFull ? 'disabled' : ''}
            >
              ${isFull ? 'Room Full (4/4)' : 'Join Topic Room'}
            </button>
          </article>`;
      })
      .join('');
    return;
  }

  // Render active 4-person group room
  const total = activeRoom.participants.length;
  document.getElementById('active-room-title').textContent = activeRoom.topic;
  document.getElementById('active-room-meta').textContent =
    `${activeRoom.visibility === 'private' ? 'Invite Only' : 'Public Topic Room'} · #${activeRoom.id} · ${
      activeRoom.tags.map((t) => `#${t}`).join(' ') || 'open discussion'
    }`;
  document.getElementById('active-room-seats').textContent =
    `${total} / ${activeRoom.maxParticipants} participants`;
  document.getElementById('room-chat-subtitle').textContent =
    `${total} / ${activeRoom.maxParticipants} seats`;

  // Sync local user's mute/cam/hand state
  const me = activeRoom.participants.find((p) => p.isMe);
  if (me) {
    me.muted = !state.roomAudioEnabled;
    me.camOn = state.roomVideoEnabled;
    me.handRaised = state.roomHandRaised;
  }

  // Video grid tiles (occupied + open seats up to maxParticipants)
  const grid = document.getElementById('group-video-grid');
  grid.classList.toggle('group-stage--single', activeRoom.maxParticipants === 1);

  const participantTiles = activeRoom.participants
    .map((p, idx) => {
      const speaking = !p.muted && idx === 0;
      const showScreen = p.isMe && state.roomScreenSharing;
      return `
        <div class="peer-tile ${speaking ? 'peer-tile--speaking' : ''}">
          ${
            showScreen
              ? `<div class="mock-video-feed">
                   <div class="mock-video-feed__avatar">SCR</div>
                   <span>Sharing Screen Preview</span>
                 </div>`
              : p.camOn
                ? `<div class="mock-video-feed ${p.isMe ? 'mock-video-feed--local' : ''}">
                     <div class="mock-video-feed__avatar">${p.initials}</div>
                     <span>${p.isMe ? 'Your Camera' : `${p.name}'s Video`}</span>
                   </div>`
                : `<div class="local-fallback">
                     <span class="local-fallback__title">${p.name} (Camera Off)</span>
                   </div>`
          }
          <div class="tile-hud-top">
            ${p.host ? '<span class="tile-pill tile-pill--host">Host</span>' : '<span></span>'}
            ${p.handRaised ? '<span class="tile-pill tile-pill--hand">Hand Raised</span>' : ''}
          </div>
          <div class="tile-hud-bottom">
            <span class="tile-pill">${p.isMe ? 'You' : p.name}</span>
            ${p.muted ? '<span class="tile-pill tile-pill--muted">Muted</span>' : '<span class="tile-pill">Mic On</span>'}
          </div>
        </div>`;
    })
    .join('');

  const openCount = Math.max(0, activeRoom.maxParticipants - total);
  const openTiles = Array.from({ length: openCount })
    .map(
      (_, i) => `
      <div class="peer-tile peer-tile--open">
        <div class="open-seat-box">
          <strong>Open Seat ${total + i + 1} of ${activeRoom.maxParticipants}</strong>
          <span>Share invite link or click "+ Simulate Peer Join"</span>
        </div>
      </div>`
    )
    .join('');

  grid.innerHTML = participantTiles + openTiles;

  // Controls state
  const muteBtn = document.getElementById('room-btn-mute');
  muteBtn.textContent = state.roomAudioEnabled ? 'Mute Mic' : 'Unmute Mic';
  muteBtn.classList.toggle('is-off', !state.roomAudioEnabled);

  const camBtn = document.getElementById('room-btn-cam');
  camBtn.textContent = state.roomVideoEnabled ? 'Camera Off' : 'Camera On';
  camBtn.classList.toggle('is-off', !state.roomVideoEnabled);

  const screenBtn = document.getElementById('room-btn-screen');
  screenBtn.textContent = state.roomScreenSharing ? 'Stop Share' : 'Share Screen';
  screenBtn.classList.toggle('is-active', state.roomScreenSharing);

  const handBtn = document.getElementById('room-btn-hand');
  handBtn.textContent = state.roomHandRaised ? 'Lower Hand' : 'Raise Hand';
  handBtn.classList.toggle('is-active', state.roomHandRaised);

  const simJoinBtn = document.getElementById('room-btn-sim-join');
  simJoinBtn.disabled = total >= activeRoom.maxParticipants;
  simJoinBtn.textContent =
    total >= activeRoom.maxParticipants ? 'Room Full (4/4)' : '+ Simulate Peer Join';

  // Participants & Room Chat
  document.getElementById('room-participants-strip').innerHTML = activeRoom.participants
    .map(
      (p) =>
        `<span class="participant-chip">${p.isMe ? 'You' : p.name}${p.host ? ' · Host' : ''}</span>`
    )
    .join('');

  const roomFeed = document.getElementById('room-chat-feed');
  roomFeed.innerHTML = activeRoom.messages
    .map((m) =>
      m.sender === 'system'
        ? `<div class="msg-system">${m.text}</div>`
        : `<div class="msg-row ${m.sender === 'You' ? 'msg-row--me' : ''}">
             <div class="msg-bubble ${m.sender === 'You' ? 'msg-bubble--me' : ''}">
               <p class="msg-bubble__text">${m.text}</p>
               <span class="msg-bubble__meta">${m.sender} · ${m.time || 'Now'}</span>
             </div>
           </div>`
    )
    .join('');
  roomFeed.scrollTop = roomFeed.scrollHeight;
}

function joinRoom(roomId) {
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room || room.participants.length >= room.maxParticipants) {
    return;
  }
  if (!room.participants.some((p) => p.isMe)) {
    room.participants.push({
      name: 'You',
      initials: 'YOU',
      isMe: true,
      host: false,
      muted: !state.roomAudioEnabled,
      camOn: state.roomVideoEnabled,
      handRaised: state.roomHandRaised,
    });
    room.messages.push({
      sender: 'system',
      text: `You joined (${room.participants.length}/${room.maxParticipants}).`,
    });
  }
  state.activeRoomId = roomId;
  navigate('rooms');
}

function leaveActiveRoom() {
  const room = getActiveRoom();
  if (room) {
    room.participants = room.participants.filter((p) => !p.isMe);
    room.messages.push({ sender: 'system', text: 'You left the room.' });
  }
  state.activeRoomId = null;
  state.roomScreenSharing = false;
  state.roomHandRaised = false;
  render();
}

function simulateRoomPeerJoin() {
  const room = getActiveRoom();
  if (!room || room.participants.length >= room.maxParticipants) {
    return;
  }
  const nextPeer = SAMPLE_PEERS.find(
    (candidate) => !room.participants.some((p) => p.name === candidate.name)
  ) || {
    name: `Guest ${room.participants.length + 1}`,
    initials: `G${room.participants.length + 1}`,
    muted: false,
    camOn: true,
    handRaised: false,
  };
  room.participants.push({ ...nextPeer, host: false });
  room.messages.push({
    sender: 'system',
    text: `${nextPeer.name} joined (${room.participants.length}/${room.maxParticipants}).`,
  });
  render();
}

function simulateRoomPeerLeave() {
  const room = getActiveRoom();
  if (!room || room.participants.length <= 1) {
    return;
  }
  const idx = [...room.participants].reverse().findIndex((p) => !p.isMe);
  if (idx !== -1) {
    const actualIdx = room.participants.length - 1 - idx;
    const [removed] = room.participants.splice(actualIdx, 1);
    room.messages.push({
      sender: 'system',
      text: `${removed.name} left (${room.participants.length}/${room.maxParticipants}).`,
    });
    render();
  }
}

function renderPresenceAndDock() {
  document.getElementById('home-online-text').textContent = `${state.onlineCount} ready for call`;
  document.getElementById('chat-presence-text').textContent =
    `${state.onlineCount} ready for call · ${state.waitingCount} waiting`;

  document.querySelectorAll('[data-proto-state]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.protoState === state.callStatus);
  });
  document
    .getElementById('proto-toggle-remote')
    .classList.toggle('is-active', state.remoteVideoOn);
}

function render() {
  renderStage();
  renderControlsAndChat();
  renderRooms();
  renderPresenceAndDock();
}

// Navigation & Events
document.querySelectorAll('[data-route]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    navigate(el.dataset.route);
  });
});

document.querySelectorAll('[data-proto-route]').forEach((btn) => {
  btn.addEventListener('click', () => navigate(btn.dataset.protoRoute));
});

document.querySelectorAll('[data-proto-state]').forEach((btn) => {
  btn.addEventListener('click', () => {
    navigate('chat');
    setCallStatus(btn.dataset.protoState);
  });
});

document.getElementById('home-lobby-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = document.getElementById('home-interests-input').value;
  const parsed = raw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (parsed.length > 0) {
    state.interests = [...new Set(parsed)].slice(0, 8);
  }
  navigate('chat');
});

document.getElementById('btn-start-next').addEventListener('click', () => {
  setCallStatus('searching');
  setTimeout(() => {
    if (state.callStatus === 'searching') {
      setCallStatus('connected');
    }
  }, 900);
});

document.getElementById('btn-stop').addEventListener('click', () => setCallStatus('disconnected'));
document.getElementById('btn-mute').addEventListener('click', () => {
  state.isAudioEnabled = !state.isAudioEnabled;
  render();
});
document.getElementById('btn-cam').addEventListener('click', () => {
  state.isVideoEnabled = !state.isVideoEnabled;
  render();
});

document.getElementById('interests-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('interest-draft');
  const tag = input.value.trim().toLowerCase().replace(/,/g, '');
  if (tag && !state.interests.includes(tag) && state.interests.length < 8) {
    state.interests.push(tag);
  }
  input.value = '';
  render();
});

document.getElementById('tag-list').addEventListener('click', (e) => {
  const tag = e.target.dataset.removeTag;
  if (tag) {
    state.interests = state.interests.filter((t) => t !== tag);
    render();
  }
});

document.getElementById('chat-composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text || state.callStatus !== 'connected') {
    return;
  }
  state.messages.push({ sender: 'me', text, time: 'Now' });
  input.value = '';
  render();
});

// Topic Rooms Events
document.getElementById('create-room-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const topicInput = document.getElementById('new-room-topic');
  const tagsInput = document.getElementById('new-room-tags');
  const capacity = Number(document.getElementById('new-room-capacity').value) || 4;
  const visibility = document.getElementById('new-room-visibility').value;

  const topic = topicInput.value.trim();
  if (!topic) {
    return;
  }
  const tags = tagsInput.value
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 3);

  const id = `rm-${Math.random().toString(36).slice(2, 6)}`;
  state.rooms.unshift({
    id,
    topic,
    tags,
    maxParticipants: Math.min(4, Math.max(2, capacity)),
    visibility,
    participants: [
      {
        name: 'You',
        initials: 'YOU',
        isMe: true,
        host: true,
        muted: !state.roomAudioEnabled,
        camOn: state.roomVideoEnabled,
        handRaised: state.roomHandRaised,
      },
    ],
    messages: [{ sender: 'system', text: `You created "${topic}" (max ${capacity}).` }],
  });
  topicInput.value = '';
  tagsInput.value = '';
  state.activeRoomId = id;
  render();
});

document.getElementById('rooms-grid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-join-room]');
  if (btn && !btn.disabled) {
    joinRoom(btn.dataset.joinRoom);
  }
});

document.getElementById('btn-leave-room').addEventListener('click', leaveActiveRoom);
document.getElementById('btn-copy-invite').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  btn.textContent = 'Invite Link Copied!';
  setTimeout(() => {
    btn.textContent = 'Copy Invite Link';
  }, 1400);
});

document.getElementById('room-btn-mute').addEventListener('click', () => {
  state.roomAudioEnabled = !state.roomAudioEnabled;
  render();
});
document.getElementById('room-btn-cam').addEventListener('click', () => {
  state.roomVideoEnabled = !state.roomVideoEnabled;
  render();
});
document.getElementById('room-btn-screen').addEventListener('click', () => {
  state.roomScreenSharing = !state.roomScreenSharing;
  render();
});
document.getElementById('room-btn-hand').addEventListener('click', () => {
  state.roomHandRaised = !state.roomHandRaised;
  render();
});
document.getElementById('room-btn-sim-join').addEventListener('click', simulateRoomPeerJoin);

document.getElementById('room-chat-composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const room = getActiveRoom();
  const input = document.getElementById('room-chat-input');
  const text = input.value.trim();
  if (!room || !text) {
    return;
  }
  room.messages.push({ sender: 'You', text, time: 'Now' });
  input.value = '';
  render();
});

// Prototype Dock Helpers
document.getElementById('proto-toggle-remote').addEventListener('click', () => {
  state.remoteVideoOn = !state.remoteVideoOn;
  if (state.remoteVideoOn && state.callStatus !== 'connected') {
    state.callStatus = 'connected';
  }
  navigate('chat');
});

document.getElementById('proto-room-plus').addEventListener('click', () => {
  if (!getActiveRoom()) {
    joinRoom(state.rooms[0].id);
  } else {
    simulateRoomPeerJoin();
  }
});

document.getElementById('proto-room-minus').addEventListener('click', () => {
  if (getActiveRoom()) {
    simulateRoomPeerLeave();
  }
});

document.getElementById('proto-room-fill').addEventListener('click', () => {
  if (!getActiveRoom()) {
    joinRoom(state.rooms[0].id);
  }
  const room = getActiveRoom();
  while (room && room.participants.length < room.maxParticipants) {
    simulateRoomPeerJoin();
  }
});

render();
