const PRESET_VIBES = ['late night', 'coding', 'lofi', 'gaming', 'design'];
const GUEST_POOL = [
  { name: 'aria', initials: 'AR', muted: false, camOn: true, handRaised: false },
  { name: 'kai', initials: 'KA', muted: true, camOn: true, handRaised: false },
  { name: 'zoe', initials: 'ZO', muted: false, camOn: true, handRaised: true },
];

const state = {
  mode: 'home',
  mobilePreview: false,
  handle: 'you',
  onlineCount: 11,
  waitingCount: 2,
  callStatus: 'idle',
  callSeconds: 0,
  micOn: true,
  camOn: true,
  vibes: ['coding', 'lofi'],
  messages: [],
  newRoomCap: 4,
  newRoomVis: 'public',
  rooms: [
    {
      id: 'rm-7f2a',
      topic: 'late night lofi & side projects',
      tags: ['lofi', 'coding'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'aria', initials: 'AR', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'kai', initials: 'KA', host: false, muted: true, camOn: true, handRaised: false },
      ],
      messages: [
        { sender: 'system', text: 'aria started the room' },
        { sender: 'aria', text: 'drop what you are building tonight', time: '23:41' },
      ],
    },
    {
      id: 'rm-9c1d',
      topic: 'webrtc + angular live debug',
      tags: ['webrtc', 'angular'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'zoe', initials: 'ZO', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'dev', initials: 'DV', host: false, muted: false, camOn: true, handRaised: false },
        { name: 'mira', initials: 'MR', host: false, muted: true, camOn: false, handRaised: true },
      ],
      messages: [{ sender: 'system', text: '3/4 hanging out' }],
    },
    {
      id: 'rm-4e8b',
      topic: 'indie playlist swap',
      tags: ['music'],
      maxParticipants: 4,
      visibility: 'public',
      participants: [
        { name: 'leo', initials: 'LE', host: true, muted: false, camOn: true, handRaised: false },
        { name: 'nia', initials: 'NI', host: false, muted: false, camOn: true, handRaised: false },
        { name: 'sam', initials: 'SM', host: false, muted: false, camOn: true, handRaised: false },
        { name: 'rae', initials: 'RA', host: false, muted: true, camOn: true, handRaised: false },
      ],
      messages: [{ sender: 'system', text: 'room is full (4/4)' }],
    },
  ],
  activeRoomId: null,
  roomMicOn: true,
  roomCamOn: true,
  roomShareOn: false,
  roomHandOn: false,
  roomChatOpen: false,
  roomUnread: 0,
};

let callTimer = null;

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function setMode(mode) {
  state.mode = mode;
  document.getElementById('view-home').classList.toggle('is-hidden', mode !== 'home');
  document.getElementById('view-vibe').classList.toggle('is-hidden', mode !== 'vibe');
  document.getElementById('view-rooms').classList.toggle('is-hidden', mode !== 'rooms');
  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.mode === mode);
  });
  render();
}

function setVibeStatus(status) {
  state.callStatus = status;
  clearInterval(callTimer);
  callTimer = null;

  if (status === 'searching') {
    state.messages = [{ sender: 'system', text: 'scanning for matching vibe...' }];
  } else if (status === 'connected') {
    state.callSeconds = 12;
    callTimer = setInterval(() => {
      state.callSeconds += 1;
      renderVibeHud();
    }, 1000);
    state.messages = [
      {
        sender: 'system',
        text: state.vibes.length ? `matched on ${state.vibes.map((v) => `#${v}`).join(' ')}` : 'matched!',
      },
      { sender: 'stranger', text: 'yo this glass ui goes crazy', time: 'now' },
      { sender: 'me', text: 'right?? zero clutter', time: 'now' },
    ];
  } else if (status === 'disconnected') {
    state.messages = [...state.messages, { sender: 'system', text: 'call ended · tap start for next' }];
  }
  render();
}

function renderVibeHud() {
  const dot = document.getElementById('vibe-status-dot');
  const label = document.getElementById('vibe-status-label');
  dot.className = `status-dot is-${state.callStatus}`;
  if (state.callStatus === 'connected') {
    label.textContent = `live · ${formatTimer(state.callSeconds)}`;
  } else if (state.callStatus === 'searching') {
    label.textContent = 'scanning...';
  } else if (state.callStatus === 'disconnected') {
    label.textContent = 'ended';
  } else {
    label.textContent = 'ready';
  }
}

function renderVibeMode() {
  renderVibeHud();

  const remote = document.getElementById('vibe-remote-stream');
  const center = document.getElementById('vibe-center');
  const shared = document.getElementById('vibe-shared-pill');

  const isLive = state.callStatus === 'connected';
  remote.classList.toggle('is-hidden', !isLive);
  center.classList.toggle('is-hidden', isLive);
  shared.classList.toggle('is-hidden', !isLive || state.vibes.length === 0);
  shared.textContent = state.vibes.map((v) => `#${v}`).join(' ');

  if (state.callStatus === 'idle') {
    center.innerHTML = `
      <div class="idle-orbital" aria-hidden="true">
        <span class="idle-orbital__outer"></span>
        <span class="idle-orbital__inner"></span>
        <div class="idle-glyph">▶</div>
      </div>
      <h2>tap in. meet someone new.</h2>
      <p>toggle #vibes on the spine or hit <kbd>esc</kbd> to skip anytime</p>
    `;
  } else if (state.callStatus === 'searching') {
    center.innerHTML = `
      <div class="radar-orb">
        <span class="radar-orb__ring"></span>
        <span class="radar-orb__core"></span>
      </div>
      <h2>finding your match...</h2>
      <p>${state.vibes.length ? `vibes: ${state.vibes.map((v) => `#${v}`).join(' ')}` : 'open to any vibe'}</p>
    `;
  } else if (state.callStatus === 'disconnected') {
    center.innerHTML = `
      <div class="idle-glyph" style="color: var(--coral)">✕</div>
      <h2>vibe ended</h2>
      <p>hit start vibe to jump into the next call</p>
    `;
  }

  // Vibe chips (active + quick presets)
  const chipList = [...new Set([...state.vibes, ...PRESET_VIBES])].slice(0, 6);
  document.getElementById('vibe-chips').innerHTML = chipList
    .map((tag) => {
      const selected = state.vibes.includes(tag);
      return `
        <span class="vibe-chip ${selected ? 'is-selected' : ''}" data-toggle-vibe="${tag}">
          #${tag}
          ${selected ? `<button type="button" data-remove-vibe="${tag}" aria-label="Remove ${tag}">×</button>` : ''}
        </span>`;
    })
    .join('');

  // Local self-cam PiP
  document.getElementById('vibe-local-stream').classList.toggle('is-hidden', !state.camOn);
  document.getElementById('vibe-local-off').classList.toggle('is-hidden', state.camOn);
  document.getElementById('vibe-local-muted').classList.toggle('is-hidden', state.micOn);

  // Stage Dock
  const micBtn = document.getElementById('vibe-btn-mic');
  const camBtn = document.getElementById('vibe-btn-cam');
  const startBtn = document.getElementById('vibe-btn-start');
  const stopBtn = document.getElementById('vibe-btn-stop');

  micBtn.textContent = state.micOn ? 'mic on' : 'muted';
  micBtn.classList.toggle('dock-btn--off', !state.micOn);
  camBtn.textContent = state.camOn ? 'cam on' : 'cam off';
  camBtn.classList.toggle('dock-btn--off', !state.camOn);

  startBtn.textContent =
    state.callStatus === 'searching'
      ? 'scanning...'
      : state.callStatus === 'connected'
        ? 'next →'
        : '⚡ start vibe';
  startBtn.disabled = state.callStatus === 'searching';
  stopBtn.disabled = state.callStatus !== 'searching' && state.callStatus !== 'connected';

  document.querySelectorAll('[data-spine-vibe]').forEach((btn) => {
    btn.classList.toggle('is-on', state.vibes.includes(btn.dataset.spineVibe));
  });
  document.querySelectorAll('[data-quick-msg]').forEach((btn) => {
    btn.disabled = !isLive;
  });

  // Chat Drawer
  document.getElementById('vibe-chat-sub').textContent =
    state.callStatus === 'connected'
      ? 'ephemeral · live'
      : state.callStatus === 'searching'
        ? 'matching...'
        : 'waiting to pair';

  const feed = document.getElementById('vibe-chat-feed');
  if (state.messages.length === 0) {
    feed.innerHTML = '<div class="chat-empty-note">messages disappear as soon as you skip.</div>';
  } else {
    feed.innerHTML = state.messages
      .map((m) =>
        m.sender === 'system'
          ? `<div class="sys-pill">${m.text}</div>`
          : `<div class="msg-row ${m.sender === 'me' ? 'msg-row--me' : ''}">
               <div class="bubble ${m.sender === 'me' ? 'bubble--me' : ''}">
                 ${m.text}
                 <span class="bubble__meta">${m.sender === 'me' ? 'you' : 'stranger'} · ${m.time || 'now'}</span>
               </div>
             </div>`
      )
      .join('');
    feed.scrollTop = feed.scrollHeight;
  }

  const chatInput = document.getElementById('vibe-chat-input');
  const chatSend = document.getElementById('vibe-chat-send');
  chatInput.disabled = !isLive;
  chatInput.placeholder = isLive ? 'say something...' : 'match to chat...';
  chatSend.disabled = !isLive;
}

function getActiveRoom() {
  return state.rooms.find((r) => r.id === state.activeRoomId) || null;
}

function seatDotsHtml(count, max) {
  const isFull = count >= max;
  const dots = Array.from({ length: max })
    .map((_, idx) => {
      const cls = idx < count ? (isFull ? 'is-full' : 'is-filled') : '';
      return `<span class="seat-dot ${cls}"></span>`;
    })
    .join('');
  return `${dots} <span>${count}/${max}</span>`;
}

function renderRoomsMode() {
  const lobby = document.getElementById('rooms-lobby');
  const stage = document.getElementById('rooms-stage');
  const active = getActiveRoom();

  lobby.classList.toggle('is-hidden', Boolean(active));
  stage.classList.toggle('is-hidden', !active);

  if (!active) {
    const preview = document.getElementById('launcher-seat-preview');
    if (preview) {
      preview.innerHTML = Array.from({ length: 4 })
        .map((_, idx) => `<span class="seat-dot ${idx < state.newRoomCap ? 'is-filled' : ''}"></span>`)
        .join('');
    }
    const countBadge = document.getElementById('channels-count-badge');
    if (countBadge) {
      countBadge.textContent = `${String(state.rooms.length).padStart(2, '0')} LIVE`;
    }
    document.getElementById('rooms-grid').innerHTML = state.rooms
      .map((room, rIdx) => {
        const count = room.participants.length;
        const full = count >= room.maxParticipants;
        const tags = room.tags.map((t) => `<span class="mini-vibe">#${t}</span>`).join('');
        const matrixCells = Array.from({ length: room.maxParticipants })
          .map((_, idx) => {
            const occupant = room.participants[idx];
            return `<div class="matrix-cell ${occupant ? 'is-filled' : ''}">${occupant ? occupant.initials : '+'}</div>`;
          })
          .join('');
        return `
          <article class="channel-row">
            <div>
              <span class="channel-row__id mono">CH // ${String(rIdx + 1).padStart(2, '0')} · ${room.visibility === 'private' ? 'INVITE' : 'PUBLIC'} · ${count}/${room.maxParticipants}</span>
              <h3 class="channel-row__title">${room.topic}</h3>
              <div class="bento-room__tags">${tags}</div>
            </div>
            <div class="channel-matrix" aria-hidden="true">${matrixCells}</div>
            <button
              type="button"
              class="dock-btn ${full ? '' : 'dock-btn--lime'}"
              data-join-room="${room.id}"
              ${full ? 'disabled' : ''}
            >
              ${full ? 'full' : 'join ↗'}
            </button>
          </article>`;
      })
      .join('');
    return;
  }

  // Active 4-Seat Group Room
  const me = active.participants.find((p) => p.isMe);
  if (me) {
    me.name = state.handle || 'you';
    me.initials = me.name.slice(0, 2).toUpperCase();
    me.muted = !state.roomMicOn;
    me.camOn = state.roomCamOn;
    me.handRaised = state.roomHandOn;
  }

  const total = active.participants.length;
  document.getElementById('active-room-title').textContent = active.topic;
  document.getElementById('active-room-sub').textContent =
    `${active.visibility === 'private' ? 'invite only' : 'public'} · #${active.id} ${active.tags.map((t) => `#${t}`).join(' ')}`;
  document.getElementById('active-room-dots').innerHTML = seatDotsHtml(total, active.maxParticipants);
  document.getElementById('room-seat-label').textContent = `${total}/${active.maxParticipants}`;

  const tiles = active.participants
    .map((p, idx) => {
      const speaking = !p.muted && idx === 0;
      const presenting = Boolean(p.isMe ? state.roomShareOn : p.screenSharing);
      return `
        <div class="group-tile ${speaking || presenting ? 'group-tile--speaking' : ''}">
          ${
            p.camOn
              ? `<div class="stream-sim ${p.isMe ? 'stream-sim--local' : ''}"><div class="stream-sim__ring">${p.initials}</div><span class="stream-sim__tag">${p.isMe ? 'you' : p.name}</span></div>`
              : `<div class="stage-center" style="padding:0"><div class="idle-glyph">${p.initials}</div><p style="margin-top:0.4rem">cam off</p></div>`
          }
          <div class="tile-bar tile-bar--top">
            ${p.host ? '<span class="mini-tag" style="color:var(--lime)">★ host</span>' : '<span></span>'}
            ${
              presenting
                ? '<span class="mini-tag" style="color:var(--cyan)">presenting</span>'
                : p.handRaised
                  ? '<span class="mini-tag" style="background:rgb(234 179 8 / 0.35)">✋ hand</span>'
                  : ''
            }
          </div>
          <div class="tile-bar tile-bar--bot">
            <span class="mini-tag">${p.isMe ? `${p.name} (you)` : p.name}</span>
            <span class="mini-tag ${p.muted ? 'mini-tag--danger' : ''}">${p.muted ? 'muted' : 'live'}</span>
          </div>
        </div>`;
    })
    .join('');

  const openTiles = Array.from({ length: Math.max(0, active.maxParticipants - total) })
    .map(
      (_, i) => `
      <div class="group-tile group-tile--open">
        <div>
          <strong style="display:block;color:#e2e8f0">open seat ${total + i + 1}/${active.maxParticipants}</strong>
          <span>share invite link or tap +peer</span>
        </div>
      </div>`
    )
    .join('');

  const presenter = state.roomShareOn
    ? active.participants.find((p) => p.isMe) || { name: state.handle || 'you', isMe: true }
    : active.participants.find((p) => p.screenSharing) || null;

  const groupGrid = document.getElementById('group-grid');
  groupGrid.dataset.count = String(active.maxParticipants);
  groupGrid.classList.toggle('is-presenting', Boolean(presenter));

  if (presenter) {
    groupGrid.innerHTML = `
      <section class="screen-spotlight" aria-label="Shared screen stage">
        <div class="screen-spotlight__hud">
          <span class="screen-share-badge">● PRESENTING · ${presenter.isMe ? `${presenter.name} (you)` : presenter.name}</span>
          ${
            presenter.isMe
              ? '<button type="button" id="proto-stop-share" class="dock-btn dock-btn--end">stop share</button>'
              : ''
          }
        </div>
        <div class="screen-canvas-mock">
          <div class="screen-canvas-mock__bar">
            <span>SCREEN // WEBRTC DISPLAY TRACK</span>
            <span>60 FPS · HD</span>
          </div>
          <div class="screen-canvas-mock__body">
            <div class="mock-pane">
              <span class="mock-line mock-line--accent"></span>
              <span class="mock-line"></span>
              <span class="mock-line" style="width:72%"></span>
              <span class="mock-line" style="width:85%"></span>
            </div>
            <div class="mock-pane">
              <span class="mock-line mock-line--accent" style="width:45%"></span>
              <span class="mock-line" style="height:68px;opacity:0.55"></span>
              <span class="mock-line" style="width:80%"></span>
            </div>
          </div>
        </div>
      </section>
      <aside class="members-rail" aria-label="Room members">${tiles}${openTiles}</aside>
    `;
    const stopShareBtn = document.getElementById('proto-stop-share');
    if (stopShareBtn) {
      stopShareBtn.addEventListener('click', () => {
        state.roomShareOn = false;
        renderRoomsMode();
      });
    }
  } else {
    groupGrid.innerHTML = tiles + openTiles;
  }

  // Room Dock
  const rMic = document.getElementById('room-btn-mic');
  const rCam = document.getElementById('room-btn-cam');
  const rShare = document.getElementById('room-btn-share');
  const rHand = document.getElementById('room-btn-hand');
  rMic.textContent = state.roomMicOn ? 'mic on' : 'muted';
  rMic.classList.toggle('dock-btn--off', !state.roomMicOn);
  rCam.textContent = state.roomCamOn ? 'cam on' : 'cam off';
  rCam.classList.toggle('dock-btn--off', !state.roomCamOn);
  rShare.textContent = state.roomShareOn ? 'stop share' : 'share';
  rShare.classList.toggle('dock-btn--active', state.roomShareOn);
  rHand.textContent = state.roomHandOn ? 'lower' : 'hand';
  rHand.classList.toggle('dock-btn--active', state.roomHandOn);

  const rChatBtn = document.getElementById('room-btn-chat');
  const rChatPopup = document.getElementById('room-chat-popup');
  const rToasts = document.getElementById('room-chat-toasts');
  const rUnread = document.getElementById('room-chat-unread');

  rChatBtn.classList.toggle('dock-btn--active', state.roomChatOpen);
  rChatPopup.classList.toggle('is-hidden', !state.roomChatOpen);
  rToasts.classList.toggle('is-hidden', state.roomChatOpen);

  rUnread.textContent = String(state.roomUnread);
  rUnread.classList.toggle('is-hidden', state.roomChatOpen || state.roomUnread === 0);

  if (!state.roomChatOpen) {
    const recent = active.messages.filter((m) => m.sender !== 'system').slice(-5);
    rToasts.innerHTML = recent
      .map(
        (m) =>
          `<div class="toast-bubble ${m.isMe ? 'toast-bubble--me' : ''}"><strong>${m.sender}:</strong>${m.text}</div>`
      )
      .join('');
  }

  // Who bar & Room Chat
  document.getElementById('room-who-bar').innerHTML = active.participants
    .map((p) => `<span class="who-pill">${p.isMe ? `${p.name} (you)` : p.name}${p.host ? ' ★' : ''}</span>`)
    .join('');

  const roomFeed = document.getElementById('room-chat-feed');
  roomFeed.innerHTML = active.messages
    .map((m) =>
      m.sender === 'system'
        ? `<div class="sys-pill">${m.text}</div>`
        : `<div class="msg-row ${m.isMe ? 'msg-row--me' : ''}">
             <div class="bubble ${m.isMe ? 'bubble--me' : ''}">
               ${m.text}
               <span class="bubble__meta">${m.sender} · ${m.time || 'now'}</span>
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
    const name = state.handle || 'you';
    room.participants.push({
      name,
      initials: name.slice(0, 2).toUpperCase(),
      isMe: true,
      host: false,
      muted: !state.roomMicOn,
      camOn: state.roomCamOn,
      handRaised: state.roomHandOn,
    });
    room.messages.push({ sender: 'system', text: `${name} dropped in (${room.participants.length}/${room.maxParticipants})` });
  }
  state.activeRoomId = roomId;
  state.roomChatOpen = false;
  state.roomUnread = room.messages.filter((m) => m.sender !== 'system').length;
  setMode('rooms');
}

function leaveRoom() {
  const active = getActiveRoom();
  if (active) {
    active.participants = active.participants.filter((p) => !p.isMe);
    active.messages.push({ sender: 'system', text: `${state.handle || 'you'} left` });
  }
  state.activeRoomId = null;
  state.roomShareOn = false;
  state.roomHandOn = false;
  state.roomChatOpen = false;
  state.roomUnread = 0;
  render();
}

function addSimulatedPeer() {
  const active = getActiveRoom();
  if (!active || active.participants.length >= active.maxParticipants) {
    return;
  }
  const next = GUEST_POOL.find((g) => !active.participants.some((p) => p.name === g.name)) || {
    name: `guest${active.participants.length + 1}`,
    initials: `G${active.participants.length + 1}`,
    muted: false,
    camOn: true,
    handRaised: false,
  };
  active.participants.push({ ...next, host: false });
  active.messages.push({
    sender: 'system',
    text: `${next.name} dropped in (${active.participants.length}/${active.maxParticipants})`,
  });
  render();
}

function removeSimulatedPeer() {
  const active = getActiveRoom();
  if (!active || active.participants.length <= 1) {
    return;
  }
  const revIdx = [...active.participants].reverse().findIndex((p) => !p.isMe);
  if (revIdx !== -1) {
    const idx = active.participants.length - 1 - revIdx;
    const [removed] = active.participants.splice(idx, 1);
    active.messages.push({
      sender: 'system',
      text: `${removed.name} left (${active.participants.length}/${active.maxParticipants})`,
    });
    render();
  }
}

function renderProtoPill() {
  document.getElementById('live-count-text').textContent = `${state.onlineCount} LIVE`;
  const homeLive = document.getElementById('home-live-pill');
  if (homeLive) {
    homeLive.textContent = `WEBRTC STUDIO // ${state.onlineCount} ONLINE // ZERO LOGINS`;
  }
  const homeBtn = document.getElementById('proto-home');
  if (homeBtn) {
    homeBtn.classList.toggle('is-on', state.mode === 'home');
  }
  const frame = document.querySelector('.app-frame');
  const vpBtn = document.getElementById('proto-viewport-toggle');
  if (frame && vpBtn) {
    frame.classList.toggle('is-mobile-preview', state.mobilePreview);
    vpBtn.classList.toggle('is-on', state.mobilePreview);
    vpBtn.textContent = state.mobilePreview ? '🖥 desktop' : '📱 mobile';
  }
  document.querySelectorAll('[data-proto-vibe]').forEach((btn) => {
    btn.classList.toggle('is-on', state.mode === 'vibe' && btn.dataset.protoVibe === state.callStatus);
  });
}

function render() {
  renderVibeMode();
  renderRoomsMode();
  renderProtoPill();
}

// Event Wiring
document.querySelectorAll('.mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => setMode(tab.dataset.mode));
});

document.getElementById('handle-input').addEventListener('input', (e) => {
  state.handle = e.target.value.trim() || 'you';
  if (getActiveRoom()) {
    renderRoomsMode();
  }
});

document.getElementById('vibe-chips').addEventListener('click', (e) => {
  const removeTag = e.target.dataset.removeVibe;
  if (removeTag) {
    state.vibes = state.vibes.filter((v) => v !== removeTag);
    renderVibeMode();
    return;
  }
  const chip = e.target.closest('[data-toggle-vibe]');
  if (!chip) {
    return;
  }
  const tag = chip.dataset.toggleVibe;
  if (state.vibes.includes(tag)) {
    state.vibes = state.vibes.filter((v) => v !== tag);
  } else if (state.vibes.length < 8) {
    state.vibes.push(tag);
  }
  renderVibeMode();
});

document.getElementById('vibe-add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('vibe-input');
  const tag = input.value.trim().toLowerCase().replace(/^#/, '');
  if (tag && !state.vibes.includes(tag) && state.vibes.length < 8) {
    state.vibes.push(tag);
  }
  input.value = '';
  renderVibeMode();
});

document.getElementById('vibe-btn-start').addEventListener('click', () => {
  setVibeStatus('searching');
  setTimeout(() => {
    if (state.callStatus === 'searching') {
      setVibeStatus('connected');
    }
  }, 850);
});

document.getElementById('vibe-btn-stop').addEventListener('click', () => setVibeStatus('disconnected'));
document.getElementById('vibe-btn-mic').addEventListener('click', () => {
  state.micOn = !state.micOn;
  renderVibeMode();
});
document.getElementById('vibe-btn-cam').addEventListener('click', () => {
  state.camOn = !state.camOn;
  renderVibeMode();
});

document.getElementById('vibe-chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('vibe-chat-input');
  const text = input.value.trim();
  if (!text || state.callStatus !== 'connected') {
    return;
  }
  state.messages.push({ sender: 'me', text, time: 'now' });
  input.value = '';
  renderVibeMode();
});

document.querySelectorAll('[data-spine-vibe]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tag = btn.dataset.spineVibe;
    if (state.vibes.includes(tag)) {
      state.vibes = state.vibes.filter((v) => v !== tag);
    } else if (state.vibes.length < 8) {
      state.vibes.push(tag);
    }
    renderVibeMode();
  });
});

document.querySelectorAll('[data-quick-msg]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (state.callStatus !== 'connected') return;
    state.messages.push({ sender: 'me', text: btn.dataset.quickMsg, time: 'now' });
    renderVibeMode();
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.mode === 'vibe') {
      if (state.callStatus === 'connected') {
        document.getElementById('vibe-btn-start').click();
      } else if (state.callStatus === 'searching') {
        setVibeStatus('disconnected');
      }
    } else if (state.mode === 'rooms' && state.roomChatOpen) {
      state.roomChatOpen = false;
      renderRoomsMode();
    }
  }
});

// Rooms Events
document.getElementById('cap-selector').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cap]');
  if (!btn) {
    return;
  }
  state.newRoomCap = Number(btn.dataset.cap);
  document.querySelectorAll('#cap-selector .seg-pill').forEach((p) => p.classList.toggle('is-active', p === btn));
  renderRoomsMode();
});

document.getElementById('vis-selector').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-vis]');
  if (!btn) {
    return;
  }
  state.newRoomVis = btn.dataset.vis;
  document.querySelectorAll('#vis-selector .seg-pill').forEach((p) => p.classList.toggle('is-active', p === btn));
});

document.getElementById('create-room-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const topicEl = document.getElementById('new-room-topic');
  const tagsEl = document.getElementById('new-room-tags');
  const topic = topicEl.value.trim();
  if (!topic) {
    return;
  }
  const tags = tagsEl.value
    .split(',')
    .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
    .filter(Boolean)
    .slice(0, 3);
  const id = `rm-${Math.random().toString(36).slice(2, 6)}`;
  const name = state.handle || 'you';
  state.rooms.unshift({
    id,
    topic,
    tags,
    maxParticipants: state.newRoomCap,
    visibility: state.newRoomVis,
    participants: [
      {
        name,
        initials: name.slice(0, 2).toUpperCase(),
        isMe: true,
        host: true,
        muted: !state.roomMicOn,
        camOn: state.roomCamOn,
        handRaised: state.roomHandOn,
      },
    ],
    messages: [{ sender: 'system', text: `${name} created room (${state.newRoomCap} max)` }],
  });
  topicEl.value = '';
  tagsEl.value = '';
  state.activeRoomId = id;
  render();
});

document.getElementById('rooms-grid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-join-room]');
  if (btn && !btn.disabled) {
    joinRoom(btn.dataset.joinRoom);
  }
});

document.getElementById('btn-leave-room').addEventListener('click', leaveRoom);
document.getElementById('btn-copy-invite').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  btn.textContent = 'copied ✓';
  setTimeout(() => {
    btn.textContent = 'copy invite';
  }, 1400);
});

document.getElementById('room-btn-mic').addEventListener('click', () => {
  state.roomMicOn = !state.roomMicOn;
  renderRoomsMode();
});
document.getElementById('room-btn-cam').addEventListener('click', () => {
  state.roomCamOn = !state.roomCamOn;
  renderRoomsMode();
});
document.getElementById('room-btn-share').addEventListener('click', () => {
  state.roomShareOn = !state.roomShareOn;
  renderRoomsMode();
});
document.getElementById('room-btn-hand').addEventListener('click', () => {
  state.roomHandOn = !state.roomHandOn;
  renderRoomsMode();
});
document.getElementById('room-btn-chat').addEventListener('click', () => {
  state.roomChatOpen = !state.roomChatOpen;
  if (state.roomChatOpen) {
    state.roomUnread = 0;
  }
  renderRoomsMode();
});
document.getElementById('room-chat-close').addEventListener('click', () => {
  state.roomChatOpen = false;
  renderRoomsMode();
});

document.getElementById('room-chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const active = getActiveRoom();
  const input = document.getElementById('room-chat-input');
  const text = input.value.trim();
  if (!active || !text) {
    return;
  }
  active.messages.push({ sender: state.handle || 'you', isMe: true, text, time: 'now' });
  input.value = '';
  renderRoomsMode();
});

// Live Canvas Simulation (Solaris Studio Noir)
(function initAmbientCanvas() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = ['255, 72, 24', '67, 97, 238', '56, 249, 215'];
  let width = 0;
  let height = 0;
  const pointer = { x: -9999, y: -9999, active: false };
  const ripples = [];
  const nodes = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (nodes.length === 0) {
      const count = Math.min(46, Math.max(22, Math.floor((width * height) / 28000)));
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          r: 1.4 + Math.random() * 2.2,
          hue: palette[i % palette.length],
        });
      }
    }
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    ripples.push({ x: e.clientX, y: e.clientY, radius: 6, alpha: 0.55 });
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    pointer.active = false;
  }, { passive: true });

  let tick = 0;
  function frame() {
    tick += 0.008;
    ctx.clearRect(0, 0, width, height);

    const blobs = [
      { cx: width * (0.2 + Math.sin(tick) * 0.1), cy: height * (0.25 + Math.cos(tick * 0.8) * 0.09), rad: Math.max(width, height) * 0.4, color: 'rgba(67, 97, 238, 0.22)' },
      { cx: width * (0.78 + Math.cos(tick * 0.9) * 0.1), cy: height * (0.68 + Math.sin(tick * 0.7) * 0.1), rad: Math.max(width, height) * 0.38, color: 'rgba(255, 72, 24, 0.17)' },
      { cx: width * (0.5 + Math.sin(tick * 0.5) * 0.14), cy: height * (0.16 + Math.cos(tick) * 0.08), rad: Math.max(width, height) * 0.3, color: 'rgba(56, 249, 215, 0.11)' },
    ];
    for (const blob of blobs) {
      const grad = ctx.createRadialGradient(blob.cx, blob.cy, 0, blob.cx, blob.cy, blob.rad);
      grad.addColorStop(0, blob.color);
      grad.addColorStop(1, 'rgba(5, 5, 8, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 140) {
          const force = ((140 - dist) / 140) * 0.55;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x = Math.max(0, Math.min(width, p.x + p.vx));
      p.y = Math.max(0, Math.min(height, p.y + p.vy));
      if (p.x <= 0 || p.x >= width) p.vx *= -1;
      if (p.y <= 0 || p.y >= height) p.vy *= -1;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.hue}, 0.55)`;
      ctx.fill();

      for (let j = i + 1; j < nodes.length; j++) {
        const q = nodes[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 130) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(248, 246, 242, ${(1 - d / 130) * 0.08})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    if (pointer.active) {
      const pGrad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 170);
      pGrad.addColorStop(0, 'rgba(255, 72, 24, 0.1)');
      pGrad.addColorStop(1, 'rgba(255, 72, 24, 0)');
      ctx.fillStyle = pGrad;
      ctx.fillRect(pointer.x - 170, pointer.y - 170, 340, 340);
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rip = ripples[i];
      rip.radius += 5.5;
      rip.alpha *= 0.93;
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 72, 24, ${rip.alpha.toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (rip.alpha < 0.03) ripples.splice(i, 1);
    }

    requestAnimationFrame(frame);
  }
  frame();
})();

// Cursor-reactive hero tilt, spotlight & cartoon eye tracking + portal spotlight
const heroWrapEl = document.getElementById('hero-stage-wrap');
const heroCardEl = document.getElementById('hero-card');
const heroRecLabel = document.getElementById('hero-rec-label');
let protoPulseCount = 0;

if (heroWrapEl && heroCardEl) {
  heroWrapEl.addEventListener('pointermove', (e) => {
    const rect = heroWrapEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const nx = Math.max(-1, Math.min(1, (rx - 0.5) * 2));
    const ny = Math.max(-1, Math.min(1, (ry - 0.5) * 2));
    heroCardEl.style.setProperty('--spotlight-pos', `${(rx * 100).toFixed(1)}% ${(ry * 100).toFixed(1)}%`);
    heroCardEl.style.transform = `perspective(950px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
    document.querySelectorAll('.hero-eyes').forEach((g) => {
      g.style.transform = `translate(${(nx * 2.8).toFixed(2)}px, ${(ny * 2.4).toFixed(2)}px)`;
    });
  });

  heroWrapEl.addEventListener('pointerleave', () => {
    heroCardEl.style.setProperty('--spotlight-pos', '50% 50%');
    heroCardEl.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg)';
    document.querySelectorAll('.hero-eyes').forEach((g) => {
      g.style.transform = 'translate(0px, 0px)';
    });
  });

  heroCardEl.addEventListener('click', () => {
    protoPulseCount += 1;
    if (heroRecLabel) heroRecLabel.textContent = `LIVE ⚡${protoPulseCount}`;
  });
}

document.querySelectorAll('.portal-card').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    card.style.setProperty('--mx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
  });
});

// Homepage mode cards + Proto Pill Shortcuts
document.querySelectorAll('[data-goto-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setMode(btn.dataset.gotoMode);
  });
});

document.getElementById('proto-viewport-toggle').addEventListener('click', () => {
  state.mobilePreview = !state.mobilePreview;
  renderProtoPill();
});

document.getElementById('proto-home').addEventListener('click', () => {
  setMode('home');
});

document.querySelectorAll('[data-proto-vibe]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setMode('vibe');
    setVibeStatus(btn.dataset.protoVibe);
  });
});

document.getElementById('proto-room-4').addEventListener('click', () => {
  if (!getActiveRoom()) {
    joinRoom(state.rooms[0].id);
  } else {
    setMode('rooms');
  }
  const active = getActiveRoom();
  while (active && active.participants.length < active.maxParticipants) {
    addSimulatedPeer();
  }
});

document.getElementById('proto-room-plus').addEventListener('click', () => {
  if (!getActiveRoom()) {
    joinRoom(state.rooms[0].id);
  } else {
    setMode('rooms');
    addSimulatedPeer();
  }
});

document.getElementById('proto-room-minus').addEventListener('click', () => {
  if (getActiveRoom()) {
    setMode('rooms');
    removeSimulatedPeer();
  }
});

render();
