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
  document.getElementById('view-solo').classList.toggle('is-hidden', mode !== 'solo');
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
  const soloBtn = document.getElementById('proto-solo');
  if (soloBtn) {
    soloBtn.classList.toggle('is-on', state.mode === 'solo' && duoOpt.phase === 'off');
  }
  const duoInviteBtn = document.getElementById('proto-duo-invite');
  if (duoInviteBtn) {
    duoInviteBtn.classList.toggle('is-on', state.mode === 'solo' && duoOpt.phase === 'invite');
  }
  const duoGateBtn = document.getElementById('proto-duo-gate');
  if (duoGateBtn) {
    duoGateBtn.classList.toggle('is-on', state.mode === 'solo' && duoOpt.phase === 'gate');
  }
  const duoLiveBtn = document.getElementById('proto-duo-live');
  if (duoLiveBtn) {
    duoLiveBtn.classList.toggle('is-on', state.mode === 'solo' && duoOpt.phase === 'live');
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
  if (typeof renderSoloPlayerUi === 'function') {
    renderSoloPlayerUi();
  }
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

document.getElementById('proto-solo').addEventListener('click', () => {
  duoOpt.phase = 'off';
  setMode('solo');
});

document.getElementById('proto-duo-invite')?.addEventListener('click', () => {
  duoOpt.phase = 'invite';
  setMode('solo');
});

document.getElementById('proto-duo-gate')?.addEventListener('click', () => {
  duoOpt.phase = 'gate';
  setMode('solo');
});

document.getElementById('proto-duo-live')?.addEventListener('click', () => {
  duoOpt.phase = 'live';
  setMode('solo');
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

// =========================================================
// MODE 4: AFTER HOURS // 3D SOLO DATE + AUDIUS-PY + WEB AUDIO
// =========================================================
const MOOD_LIBRARY = {
  night: {
    label: 'LATE NIGHT // 84 BPM',
    chords: [
      [220, 261.63, 329.63, 392],
      [174.61, 220, 261.63, 329.63],
      [196, 246.94, 293.66, 349.23],
      [164.81, 196, 246.94, 293.66],
    ],
    tracks: [
      { id: 'aud-n1', title: 'midnight skyline drive', artist: '@velvetwave', genre: 'synthwave', emoji: '🌙', dur: 204, bpm: 84, plays: '48.2K' },
      { id: 'aud-n2', title: 'neon rain on glass', artist: '@kurobeatz', genre: 'lo-fi', emoji: '✨', dur: 186, bpm: 80, plays: '31.9K' },
      { id: 'aud-n3', title: '3am subway echoes', artist: '@lofiluna', genre: 'r&b', emoji: '🚇', dur: 222, bpm: 86, plays: '62.4K' },
      { id: 'aud-n4', title: 'lavender cassette tape', artist: '@solis.audio', genre: 'ambient', emoji: '📼', dur: 174, bpm: 82, plays: '19.5K' },
    ],
  },
  main: {
    label: 'MAIN CHARACTER // 112 BPM',
    chords: [
      [261.63, 329.63, 392, 493.88],
      [293.66, 349.23, 440, 523.25],
      [220, 261.63, 329.63, 392],
      [246.94, 293.66, 392, 440],
    ],
    tracks: [
      { id: 'aud-m1', title: 'golden hour strut', artist: '@novapulse', genre: 'house', emoji: '🔥', dur: 192, bpm: 112, plays: '94.1K' },
      { id: 'aud-m2', title: 'rooftop champagne synth', artist: '@aria.wav', genre: 'synthwave', emoji: '🪩', dur: 178, bpm: 116, plays: '55.7K' },
      { id: 'aud-m3', title: 'unbothered cruise', artist: '@kaizen_808', genre: 'hip-hop', emoji: '⚡', dur: 205, bpm: 108, plays: '41.3K' },
      { id: 'aud-m4', title: 'velvet runway loop', artist: '@mira.fm', genre: 'r&b', emoji: '👑', dur: 168, bpm: 114, plays: '27.8K' },
    ],
  },
  focus: {
    label: 'SOFT FOCUS // 76 BPM',
    chords: [
      [196, 246.94, 293.66, 369.99],
      [164.81, 220, 246.94, 329.63],
      [174.61, 220, 261.63, 329.63],
      [146.83, 196, 220, 293.66],
    ],
    tracks: [
      { id: 'aud-f1', title: 'deep flow oceanics', artist: '@calmfield', genre: 'ambient', emoji: '🌊', dur: 248, bpm: 76, plays: '72.0K' },
      { id: 'aud-f2', title: 'minimalist desk glow', artist: '@study.arc', genre: 'lo-fi', emoji: '🎧', dur: 215, bpm: 74, plays: '38.4K' },
      { id: 'aud-f3', title: 'aurora clouddrift', artist: '@norahertz', genre: 'electronic', emoji: '🫧', dur: 230, bpm: 78, plays: '51.2K' },
      { id: 'aud-f4', title: 'zen terminal ambient', artist: '@monotype', genre: 'ambient', emoji: '🪴', dur: 196, bpm: 72, plays: '24.6K' },
    ],
  },
  rain: {
    label: 'RAINY HEART // 70 BPM',
    chords: [
      [174.61, 207.65, 261.63, 311.13],
      [155.56, 196, 233.08, 293.66],
      [130.81, 164.81, 196, 246.94],
      [146.83, 174.61, 220, 261.63],
    ],
    tracks: [
      { id: 'aud-r1', title: 'letters never sent', artist: '@rainymilo', genre: 'r&b', emoji: '🌧', dur: 212, bpm: 70, plays: '83.5K' },
      { id: 'aud-r2', title: 'candlelight & static', artist: '@echoes.of', genre: 'lo-fi', emoji: '🕯', dur: 198, bpm: 68, plays: '44.9K' },
      { id: 'aud-r3', title: 'warm tea at midnight', artist: '@sonder.lofi', genre: 'hip-hop', emoji: '☕', dur: 185, bpm: 72, plays: '36.1K' },
      { id: 'aud-r4', title: 'windowpane reflections', artist: '@zoe.keys', genre: 'ambient', emoji: '🥀', dur: 226, bpm: 70, plays: '29.3K' },
    ],
  },
  euphoria: {
    label: 'EUPHORIA // 124 BPM',
    chords: [
      [293.66, 369.99, 440, 554.37],
      [329.63, 415.3, 493.88, 659.25],
      [246.94, 293.66, 369.99, 440],
      [261.63, 329.63, 392, 493.88],
    ],
    tracks: [
      { id: 'aud-e1', title: 'prism skyrocket', artist: '@cyan.club', genre: 'electronic', emoji: '⚡', dur: 188, bpm: 124, plays: '112K' },
      { id: 'aud-e2', title: 'starlight overdrive', artist: '@hyperbabe', genre: 'house', emoji: '🌌', dur: 176, bpm: 126, plays: '67.4K' },
      { id: 'aud-e3', title: 'electric mirage', artist: '@solaris_dj', genre: 'synthwave', emoji: '💎', dur: 202, bpm: 122, plays: '53.0K' },
      { id: 'aud-e4', title: 'kaleidoscope pulse', artist: '@lux.wav', genre: 'electronic', emoji: '🎆', dur: 194, bpm: 128, plays: '41.8K' },
    ],
  },
};

const soloState = {
  mood: 'night',
  genre: 'all',
  tracks: [...MOOD_LIBRARY.night.tracks],
  activeIdx: 0,
  playing: false,
  elapsed: 24,
  rate: 1,
  rainOn: false,
  orbit8dOn: false,
  loopOn: false,
  shuffleOn: false,
  searchQuery: '',
  mobilePane: 'deck',
};

let audioCtx = null;
let masterGain = null;
let pannerNode = null;
let rainGain = null;
let rainSource = null;
let chordTimer = null;
let chordStep = 0;
let orbitPhase = 0;
let playTick = null;

function ensureAudioEngine() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audioCtx = new Ctx();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.22;
  pannerNode = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
  if (pannerNode) {
    masterGain.connect(pannerNode);
    pannerNode.connect(audioCtx.destination);
  } else {
    masterGain.connect(audioCtx.destination);
  }
}

function toggleRainAudio(enable) {
  if (!enable) {
    if (rainGain && audioCtx) {
      rainGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.12);
    }
    return;
  }
  ensureAudioEngine();
  if (!audioCtx) return;
  if (!rainSource) {
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.96 * b0 + white * 0.04;
      data[i] = b0 * 0.85;
    }
    rainSource = audioCtx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    rainGain = audioCtx.createGain();
    rainGain.gain.value = 0.001;
    rainSource.connect(filter);
    filter.connect(rainGain);
    rainGain.connect(audioCtx.destination);
    rainSource.start();
  }
  rainGain.gain.setTargetAtTime(0.14, audioCtx.currentTime, 0.25);
}

function triggerWarmChord() {
  if (!audioCtx || !masterGain || !soloState.playing) return;
  const pack = MOOD_LIBRARY[soloState.mood] || MOOD_LIBRARY.night;
  const freqs = pack.chords[chordStep % pack.chords.length];
  chordStep += 1;
  const now = audioCtx.currentTime;
  const dur = 2.4 / soloState.rate;
  const pitchFactor = soloState.rate === 0.85 ? 0.94 : soloState.rate === 1.15 ? 1.07 : 1;

  freqs.forEach((f, idx) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const filt = audioCtx.createBiquadFilter();
    osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f * pitchFactor, now);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(soloState.rate < 1 ? 650 : 1400, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.12 / freqs.length, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filt);
    filt.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  });
}

function setSoloPlaying(playing) {
  soloState.playing = playing;
  clearInterval(chordTimer);
  clearInterval(playTick);
  chordTimer = null;
  playTick = null;

  if (playing) {
    ensureAudioEngine();
    triggerWarmChord();
    chordTimer = setInterval(triggerWarmChord, Math.round(2100 / soloState.rate));
    playTick = setInterval(() => {
      const track = soloState.tracks[soloState.activeIdx];
      if (!track) return;
      soloState.elapsed += soloState.rate;
      if (soloState.elapsed >= track.dur) {
        if (!soloState.loopOn) {
          if (soloState.shuffleOn && soloState.tracks.length > 1) {
            let nextIdx = soloState.activeIdx;
            while (nextIdx === soloState.activeIdx) {
              nextIdx = Math.floor(Math.random() * soloState.tracks.length);
            }
            soloState.activeIdx = nextIdx;
          } else {
            soloState.activeIdx = (soloState.activeIdx + 1) % soloState.tracks.length;
          }
        }
        soloState.elapsed = 0;
      }
      renderSoloPlayerUi();
    }, 1000);
  }
  renderSoloPlayerUi();
}

function renderSoloPlayerUi() {
  const root = document.getElementById('view-solo');
  if (!root) return;
  root.dataset.mood = soloState.mood;
  root.dataset.mobilePane = soloState.mobilePane || 'deck';
  root.classList.toggle('is-playing', soloState.playing);
  const spinSec = (4.5 / soloState.rate).toFixed(2);
  root.style.setProperty('--spin-dur', `${spinSec}s`);

  const pack = MOOD_LIBRARY[soloState.mood] || MOOD_LIBRARY.night;
  const track = soloState.tracks[soloState.activeIdx] || pack.tracks[0];
  let progressPct = 0;
  if (track) {
    document.getElementById('solo-cover-art').textContent = track.emoji || '🎵';
    document.getElementById('solo-track-title').textContent = track.title;
    document.getElementById('solo-track-artist').textContent = `audius · ${track.artist} · ${track.plays} plays`;
    document.getElementById('solo-mood-badge').textContent = `${pack.label} · ${soloState.rate}×`;
    document.getElementById('solo-time-now').textContent = formatTimer(Math.floor(soloState.elapsed));
    document.getElementById('solo-time-end').textContent = formatTimer(track.dur);
    progressPct = track.dur ? Math.min(100, Math.round((soloState.elapsed / track.dur) * 100)) : 0;
    document.getElementById('solo-scrub').value = String(progressPct);

    const miniArt = document.getElementById('solo-mini-art');
    const miniTitle = document.getElementById('solo-mini-title');
    const miniArtist = document.getElementById('solo-mini-artist');
    const miniBar = document.getElementById('solo-mini-progress-bar');
    if (miniArt) miniArt.textContent = track.emoji || '🌙';
    if (miniTitle) miniTitle.textContent = track.title;
    if (miniArtist) miniArtist.textContent = `${track.artist} · ${pack.label.split(' //')[0].toLowerCase()}`;
    if (miniBar) miniBar.style.width = `${progressPct}%`;
  }

  const miniPlay = document.getElementById('solo-mini-play');
  if (miniPlay) {
    miniPlay.textContent = soloState.playing ? '❚❚' : '▶';
  }
  const mobileBadge = document.getElementById('solo-mobile-track-badge');
  if (mobileBadge) {
    mobileBadge.textContent = String(soloState.tracks.length).padStart(2, '0');
  }
  document.querySelectorAll('[data-solo-pane]').forEach((tab) => {
    const active = tab.dataset.soloPane === (soloState.mobilePane || 'deck');
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  document.getElementById('solo-play').textContent = soloState.playing ? '❚❚ pause vibe' : '▶ play vibe';
  document.getElementById('solo-fx-rain').classList.toggle('is-on', soloState.rainOn);
  document.getElementById('solo-fx-8d').classList.toggle('is-on', soloState.orbit8dOn);
  document.getElementById('solo-fx-loop').classList.toggle('is-on', soloState.loopOn);
  document.getElementById('solo-fx-shuffle').classList.toggle('is-on', soloState.shuffleOn);
  document.querySelectorAll('[data-fx-rate]').forEach((btn) => {
    btn.classList.toggle('is-on', Number(btn.dataset.fxRate) === soloState.rate);
  });
  document.querySelectorAll('.mood-orb').forEach((orb) => {
    orb.classList.toggle('is-active', orb.dataset.mood === soloState.mood);
  });
  document.querySelectorAll('[data-genre]').forEach((chip) => {
    chip.classList.toggle('is-on', chip.dataset.genre === soloState.genre);
  });

  const qLabel = document.getElementById('solo-queue-label');
  if (qLabel) {
    qLabel.textContent = soloState.genre === 'all' ? 'CURATED FOR MOOD' : `GENRE // ${soloState.genre.toUpperCase()}`;
  }
  document.getElementById('solo-queue-count').textContent =
    `${String(soloState.tracks.length).padStart(2, '0')} TRACKS`;

  const listEl = document.getElementById('solo-track-list');
  listEl.innerHTML = soloState.tracks
    .map(
      (t, idx) => `
      <button type="button" class="track-row ${idx === soloState.activeIdx ? 'is-active' : ''}" data-solo-track="${idx}">
        <span class="track-row__art">${t.emoji || '🎧'}</span>
        <span class="track-row__meta">
          <span class="track-row__title">${t.title}</span>
          <span class="track-row__sub">${t.artist} · ${t.bpm || 90} bpm · ${t.genre || 'indie'}</span>
        </span>
        <span class="track-row__right">
          ${
            idx === soloState.activeIdx
              ? '<span class="track-eq" aria-label="Playing"><span></span><span></span><span></span><span></span></span>'
              : ''
          }
          <span class="track-row__dur mono">${formatTimer(t.dur)}</span>
        </span>
      </button>`
    )
    .join('');
}

// 3D Stage Pointer Tilt + 64-Bar Radial Frequency Canvas
const soloStageWrap = document.getElementById('solo-stage-wrap');
const solo3dRig = document.getElementById('solo-3d-rig');
if (soloStageWrap && solo3dRig) {
  soloStageWrap.addEventListener('pointermove', (e) => {
    const rect = soloStageWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    solo3dRig.style.transform = `rotateX(${(-ny * 9).toFixed(2)}deg) rotateY(${(nx * 11).toFixed(2)}deg)`;
  });
  soloStageWrap.addEventListener('pointerleave', () => {
    solo3dRig.style.transform = 'rotateX(0deg) rotateY(0deg)';
  });
}

(function initSoloRadialVisualizer() {
  const canvas = document.getElementById('solo-viz-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const bars = 64;
  let phase = 0;

  function draw() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(rect.width * dpr);
      const h = Math.floor(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const cx = rect.width / 2;
      const cy = rect.height / 2 - 22;
      const baseR = Math.min(rect.width, rect.height) * 0.28;
      phase += soloState.playing ? 0.055 * soloState.rate : 0.014;

      if (soloState.orbit8dOn && pannerNode && audioCtx) {
        orbitPhase += 0.025;
        pannerNode.pan.setValueAtTime(Math.sin(orbitPhase) * 0.85, audioCtx.currentTime);
      } else if (pannerNode && audioCtx) {
        pannerNode.pan.setValueAtTime(0, audioCtx.currentTime);
      }

      const style = getComputedStyle(document.getElementById('view-solo'));
      const cA = style.getPropertyValue('--mood-a').trim() || '#a855f7';
      const cB = style.getPropertyValue('--mood-b').trim() || '#38f9d7';

      for (let i = 0; i < bars; i++) {
        const ang = (i / bars) * Math.PI * 2;
        const amp = soloState.playing
          ? 12 + Math.abs(Math.sin(phase + i * 0.45) * Math.cos(phase * 0.6 - i * 0.2)) * 34
          : 4 + Math.sin(phase + i * 0.35) * 4;
        const x1 = cx + Math.cos(ang) * baseR;
        const y1 = cy + Math.sin(ang) * baseR;
        const x2 = cx + Math.cos(ang) * (baseR + amp);
        const y2 = cy + Math.sin(ang) * (baseR + amp);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = i % 2 === 0 ? cA : cB;
        ctx.globalAlpha = soloState.playing ? 0.72 : 0.32;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

function applyMoodAndGenreTracks() {
  const moodTracks = MOOD_LIBRARY[soloState.mood].tracks;
  if (soloState.genre === 'all') {
    soloState.tracks = [...moodTracks];
  } else {
    const allTracks = Object.values(MOOD_LIBRARY).flatMap((m) => m.tracks);
    const prioritized = [
      ...moodTracks.filter((t) => t.genre === soloState.genre),
      ...allTracks.filter((t) => t.genre === soloState.genre && !moodTracks.includes(t)),
    ];
    soloState.tracks = prioritized.length ? prioritized : [...moodTracks];
  }
  soloState.activeIdx = 0;
  soloState.elapsed = 0;
}

document.getElementById('mood-orbs').addEventListener('click', (e) => {
  const orb = e.target.closest('[data-mood]');
  if (!orb) return;
  soloState.mood = orb.dataset.mood;
  applyMoodAndGenreTracks();
  if (soloState.playing) setSoloPlaying(true);
  renderSoloPlayerUi();
});

document.getElementById('solo-genre-chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-genre]');
  if (!chip) return;
  soloState.genre = chip.dataset.genre;
  applyMoodAndGenreTracks();
  if (soloState.playing) setSoloPlaying(true);
  renderSoloPlayerUi();
});

document.getElementById('solo-play').addEventListener('click', () => setSoloPlaying(!soloState.playing));
document.getElementById('solo-vinyl').addEventListener('click', () => setSoloPlaying(!soloState.playing));
document.getElementById('solo-prev').addEventListener('click', () => {
  soloState.activeIdx = (soloState.activeIdx - 1 + soloState.tracks.length) % soloState.tracks.length;
  soloState.elapsed = 0;
  if (soloState.playing) setSoloPlaying(true);
  renderSoloPlayerUi();
});
document.getElementById('solo-next').addEventListener('click', () => {
  if (soloState.shuffleOn && soloState.tracks.length > 1) {
    let nextIdx = soloState.activeIdx;
    while (nextIdx === soloState.activeIdx) {
      nextIdx = Math.floor(Math.random() * soloState.tracks.length);
    }
    soloState.activeIdx = nextIdx;
  } else {
    soloState.activeIdx = (soloState.activeIdx + 1) % soloState.tracks.length;
  }
  soloState.elapsed = 0;
  if (soloState.playing) setSoloPlaying(true);
  renderSoloPlayerUi();
});

document.getElementById('solo-scrub').addEventListener('input', (e) => {
  const track = soloState.tracks[soloState.activeIdx];
  if (!track) return;
  soloState.elapsed = (Number(e.target.value) / 100) * track.dur;
  renderSoloPlayerUi();
});

document.querySelectorAll('[data-fx-rate]').forEach((btn) => {
  btn.addEventListener('click', () => {
    soloState.rate = Number(btn.dataset.fxRate);
    if (soloState.playing) setSoloPlaying(true);
    renderSoloPlayerUi();
  });
});

document.getElementById('solo-fx-rain').addEventListener('click', () => {
  soloState.rainOn = !soloState.rainOn;
  toggleRainAudio(soloState.rainOn);
  renderSoloPlayerUi();
});

document.getElementById('solo-fx-8d').addEventListener('click', () => {
  soloState.orbit8dOn = !soloState.orbit8dOn;
  renderSoloPlayerUi();
});

document.getElementById('solo-fx-loop').addEventListener('click', () => {
  soloState.loopOn = !soloState.loopOn;
  renderSoloPlayerUi();
});

document.getElementById('solo-fx-shuffle').addEventListener('click', () => {
  soloState.shuffleOn = !soloState.shuffleOn;
  renderSoloPlayerUi();
});

document.getElementById('solo-track-list').addEventListener('click', (e) => {
  const row = e.target.closest('[data-solo-track]');
  if (!row) return;
  soloState.activeIdx = Number(row.dataset.soloTrack);
  soloState.elapsed = 0;
  setSoloPlaying(true);
});

const soloSearchInputEl = document.getElementById('solo-search-input');
let soloSearchDebounce = null;

function applyLocalSoloFilter(query) {
  const q = query.trim().toLowerCase();
  if (!q) {
    applyMoodAndGenreTracks();
    renderSoloPlayerUi();
    return false;
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const all = Object.values(MOOD_LIBRARY).flatMap((m) => m.tracks);
  const filtered = all.filter((t) => {
    const text = `${t.title} ${t.artist} ${t.genre || ''}`.toLowerCase();
    return tokens.every((tok) => text.includes(tok));
  });
  soloState.tracks = filtered;
  soloState.activeIdx = 0;
  soloState.elapsed = 0;
  renderSoloPlayerUi();
  return true;
}

soloSearchInputEl.addEventListener('input', () => {
  const q = soloSearchInputEl.value;
  clearTimeout(soloSearchDebounce);
  const hasQuery = applyLocalSoloFilter(q);
  if (hasQuery) {
    soloSearchDebounce = setTimeout(() => {
      document.getElementById('solo-search-form').dispatchEvent(new Event('submit'));
    }, 350);
  }
});

document.getElementById('solo-search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearTimeout(soloSearchDebounce);
  const q = document.getElementById('solo-search-input').value.trim();
  if (!q) {
    applyMoodAndGenreTracks();
    renderSoloPlayerUi();
    return;
  }
  try {
    const res = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&limit=6`
    );
    const json = await res.json();
    const list = (json.data || []).map((t) => ({
      id: t.id,
      title: t.title || q,
      artist: `@${t.user?.handle || 'audius'}`,
      emoji: '🎧',
      dur: Number(t.duration) || 195,
      bpm: 96,
      plays: `${t.play_count || 1200}`,
    }));
    if (list.length > 0) {
      soloState.tracks = list;
      soloState.activeIdx = 0;
      soloState.elapsed = 0;
      renderSoloPlayerUi();
      return;
    }
  } catch {
    // Fallback to local mood match if offline or CORS restricted
  }
  const all = Object.values(MOOD_LIBRARY).flatMap((m) => m.tracks);
  const filtered = all.filter(
    (t) => t.title.toLowerCase().includes(q.toLowerCase()) || t.artist.toLowerCase().includes(q.toLowerCase())
  );
  soloState.tracks = filtered.length ? filtered : [{ id: 'aud-custom', title: q, artist: '@audius.search', emoji: '✨', dur: 192, bpm: 95, plays: 'LIVE' }];
  soloState.activeIdx = 0;
  soloState.elapsed = 0;
  renderSoloPlayerUi();
});

renderSoloPlayerUi();

// =========================================================
// OPTIONAL DUO CO-LISTEN INSIDE AFTER HOURS (#view-solo)
// =========================================================
const duoOpt = {
  phase: 'off', // 'off' | 'invite' | 'gate' | 'live'
  code: 'MOON-42',
  micOn: true,
  duckOn: true,
  partnerSpeaking: false,
  lastDj: 'YOU × ARIA',
  whispers: [
    { sender: 'sys', text: 'synced on #MOON-42 · both can DJ' },
    { sender: 'aria', text: 'this synth drop hits different at midnight ✨' },
  ],
};

let duoAriaSpeakTimer = null;

function pushSoloWhisper(sender, text) {
  duoOpt.whispers = [...duoOpt.whispers.slice(-2), { sender, text }];
  renderSoloDuoUi();
}

function spawnDuoReaction(emoji, xPct = 20 + Math.random() * 60) {
  const layer = document.getElementById('duo-react-layer');
  if (!layer) return;
  const chip = document.createElement('span');
  chip.className = 'duo-floating-react';
  chip.textContent = emoji;
  chip.style.left = `${xPct}%`;
  layer.appendChild(chip);
  setTimeout(() => chip.remove(), 1850);
}

function renderSoloDuoUi() {
  const root = document.getElementById('view-solo');
  if (!root) return;
  const isLive = duoOpt.phase === 'live';
  const isInvite = duoOpt.phase === 'invite';
  const isGate = duoOpt.phase === 'gate';

  root.classList.toggle('is-duo-live', isLive);
  const eyebrow = document.getElementById('solo-eyebrow-text');
  if (eyebrow) {
    eyebrow.textContent = isLive ? 'AFTER HOURS // DUO FREQUENCY' : 'AFTER HOURS // SOLO DATE RITUAL';
  }
  const listenerText = document.getElementById('solo-listener-text');
  if (listenerText) {
    listenerText.textContent = isLive ? '2 SYNCED' : '1 LISTENER';
  }

  document.getElementById('solo-duo-callout')?.classList.toggle('is-hidden', duoOpt.phase === 'live');
  document.getElementById('solo-duo-sync-pill')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('solo-duo-drawer')?.classList.toggle('is-hidden', !isInvite);
  document.getElementById('duo-guest-gate')?.classList.toggle('is-hidden', !isGate);
  document.getElementById('solo-duo-hud')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('duo-node-me')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('duo-node-partner')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('duo-whisper-feed')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('solo-duo-interact')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('solo-duo-sim-strip')?.classList.toggle('is-hidden', !isLive);
  document.getElementById('solo-intention-card')?.classList.toggle('is-hidden', isLive);

  const codeChip = document.getElementById('duo-lobby-code');
  if (codeChip) codeChip.textContent = `SYNC #${duoOpt.code}`;

  const cur = soloState.tracks[soloState.activeIdx];
  const gateTrack = document.getElementById('duo-gate-track');
  if (gateTrack && cur) gateTrack.textContent = cur.title;

  const djBadge = document.getElementById('duo-dj-badge');
  if (djBadge) djBadge.textContent = `SHARED DJ // ${duoOpt.lastDj}`;

  const playBtn = document.getElementById('solo-play');
  if (playBtn && isLive) {
    playBtn.textContent = soloState.playing ? '❚❚ pause for both' : '▶ play for both';
  }

  const micBtn = document.getElementById('duo-mic-btn');
  if (micBtn) {
    micBtn.classList.toggle('is-on', duoOpt.micOn);
    micBtn.textContent = duoOpt.micOn ? '🎙 mic live' : '🎙 mic muted';
  }

  const duckBtn = document.getElementById('duo-duck-btn');
  if (duckBtn) {
    duckBtn.classList.toggle('is-on', duoOpt.duckOn);
    duckBtn.textContent = duoOpt.duckOn ? '🎚 soft duck' : '🎚 duck off';
  }

  const partnerNode = document.getElementById('duo-node-partner');
  partnerNode?.classList.toggle('is-speaking', duoOpt.partnerSpeaking);
  document.getElementById('gaze-char-partner')?.classList.toggle('is-speaking', duoOpt.partnerSpeaking);
  const travelEmoji = document.getElementById('duo-travel-emoji');
  if (travelEmoji && cur) {
    travelEmoji.textContent = cur.emoji || '🌙';
  }
  const meMicEl = document.getElementById('duo-me-mic-state');
  if (meMicEl) meMicEl.textContent = duoOpt.micOn ? 'mic live' : 'muted';
  const partnerMicEl = document.getElementById('duo-partner-mic-state');
  if (partnerMicEl) {
    partnerMicEl.textContent = duoOpt.partnerSpeaking
      ? duoOpt.duckOn
        ? 'speaking · ducking music'
        : 'speaking'
      : 'listening';
  }

  const feedEl = document.getElementById('duo-whisper-feed');
  if (feedEl) {
    feedEl.innerHTML = duoOpt.whispers
      .map((w) =>
        w.sender === 'sys'
          ? `<span class="duo-whisper-chip duo-whisper-chip--sys">${w.text}</span>`
          : `<span class="duo-whisper-chip"><strong>${w.sender}:</strong>${w.text}</span>`
      )
      .join('');
  }
}

const _baseRenderSoloPlayerUi = renderSoloPlayerUi;
renderSoloPlayerUi = function () {
  _baseRenderSoloPlayerUi();
  renderSoloDuoUi();
};

function copyDuoInviteFeedback(el) {
  const prev = el.textContent;
  el.textContent = '✓ link copied!';
  setTimeout(() => {
    el.textContent = prev;
  }, 1500);
}

document.getElementById('solo-duo-callout')?.addEventListener('click', () => {
  duoOpt.phase = 'invite';
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('duo-close-drawer')?.addEventListener('click', () => {
  duoOpt.phase = 'off';
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('solo-duo-drawer')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    duoOpt.phase = 'off';
    renderSoloPlayerUi();
    renderProtoPill();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.mode === 'solo' && duoOpt.phase === 'invite') {
    duoOpt.phase = 'off';
    renderSoloPlayerUi();
    renderProtoPill();
  }
});

document.getElementById('duo-end-btn')?.addEventListener('click', () => {
  duoOpt.phase = 'off';
  duoOpt.partnerSpeaking = false;
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('duo-lobby-copy')?.addEventListener('click', (e) => {
  copyDuoInviteFeedback(e.currentTarget);
});

document.getElementById('duo-sim-partner-join')?.addEventListener('click', () => {
  duoOpt.phase = 'live';
  pushSoloWhisper('sys', `aria tuned in on #${duoOpt.code} · synced 18ms`);
  spawnDuoReaction('🫶', 52);
  setSoloPlaying(true);
  renderProtoPill();
});

document.getElementById('duo-preview-gate')?.addEventListener('click', () => {
  duoOpt.phase = 'gate';
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('duo-unlock-btn')?.addEventListener('click', () => {
  duoOpt.phase = 'live';
  soloState.elapsed = 74;
  pushSoloWhisper('sys', 'audio unlocked · jumped to 01:14 live');
  setSoloPlaying(true);
  renderProtoPill();
});

document.getElementById('duo-gate-cancel')?.addEventListener('click', () => {
  duoOpt.phase = 'off';
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('duo-join-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = document.getElementById('duo-join-input').value.trim().toUpperCase();
  if (code) duoOpt.code = code;
  duoOpt.phase = 'gate';
  renderSoloPlayerUi();
  renderProtoPill();
});

document.getElementById('duo-mic-btn')?.addEventListener('click', () => {
  duoOpt.micOn = !duoOpt.micOn;
  renderSoloDuoUi();
});

document.getElementById('duo-duck-btn')?.addEventListener('click', () => {
  duoOpt.duckOn = !duoOpt.duckOn;
  renderSoloDuoUi();
});

document.querySelectorAll('[data-duo-react]').forEach((btn) => {
  btn.addEventListener('click', () => {
    spawnDuoReaction(btn.dataset.duoReact);
  });
});

document.getElementById('duo-whisper-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('duo-whisper-input');
  const text = input.value.trim();
  if (!text) return;
  pushSoloWhisper('you', text);
  input.value = '';
});

document.getElementById('sim-aria-skip')?.addEventListener('click', () => {
  soloState.activeIdx = (soloState.activeIdx + 1) % soloState.tracks.length;
  soloState.elapsed = 0;
  duoOpt.lastDj = 'ARIA SKIPPED';
  const next = soloState.tracks[soloState.activeIdx];
  pushSoloWhisper('sys', `aria changed track -> ${next?.title || 'next'}`);
  spawnDuoReaction('✨', 72);
  setSoloPlaying(true);
});

document.getElementById('sim-aria-whisper')?.addEventListener('click', () => {
  const lines = [
    'wait turn the bass up on this part 🔥',
    'omg this feels like a late night drive',
    'okay hold on, queueing one more right after this',
    'you + this track = unmatched',
  ];
  const pick = lines[Math.floor(Math.random() * lines.length)];
  pushSoloWhisper('aria', pick);
  spawnDuoReaction('🫶', 68);
});

document.getElementById('sim-aria-voice')?.addEventListener('click', () => {
  clearTimeout(duoAriaSpeakTimer);
  duoOpt.partnerSpeaking = !duoOpt.partnerSpeaking;
  renderSoloDuoUi();
  if (duoOpt.partnerSpeaking) {
    duoAriaSpeakTimer = setTimeout(() => {
      duoOpt.partnerSpeaking = false;
      renderSoloDuoUi();
    }, 3200);
  }
});

document.getElementById('sim-aria-react')?.addEventListener('click', () => {
  const emojis = ['🫶', '🌙', '🔥', '🥹', '✨'];
  spawnDuoReaction(emojis[Math.floor(Math.random() * emojis.length)], 72);
});

document.getElementById('solo-mobile-tabs')?.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-solo-pane]');
  if (!tab) return;
  soloState.mobilePane = tab.dataset.soloPane;
  renderSoloPlayerUi();
});

document.getElementById('solo-mini-expand')?.addEventListener('click', () => {
  soloState.mobilePane = 'deck';
  renderSoloPlayerUi();
});

document.getElementById('solo-mini-play')?.addEventListener('click', () => {
  setSoloPlaying(!soloState.playing);
});

document.getElementById('solo-mini-next')?.addEventListener('click', () => {
  document.getElementById('solo-next')?.click();
});

document.getElementById('duo-gaze-stage')?.addEventListener('click', () => {
  setSoloPlaying(!soloState.playing);
});

(function initDuoGazeSoundStream() {
  const stage = document.getElementById('duo-gaze-stage');
  const canvas = document.getElementById('duo-gaze-canvas');
  const orb = document.getElementById('duo-travel-song');
  if (!stage || !canvas || !orb) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const notes = Array.from({ length: 14 }, (_, idx) => ({
    progress: idx / 14,
    dir: idx % 2 === 0 ? 1 : -1,
    speed: 0.0028 + (idx % 5) * 0.0007,
    lane: (idx % 3) - 1,
    glyph: idx % 3 === 0 ? '♪' : idx % 3 === 1 ? '♫' : '•',
    size: idx % 3 === 2 ? 3.2 : 12,
  }));

  let t = 0;

  function draw() {
    const rect = stage.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && duoOpt.phase === 'live') {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(rect.width * dpr);
      const h = Math.floor(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const speedMult = soloState.playing ? soloState.rate : 0.25;
      t += 0.042 * speedMult;

      const x0 = rect.width * 0.22;
      const x1 = rect.width * 0.78;
      const span = Math.max(40, x1 - x0);
      const midY = rect.height * 0.56;
      const ampBase = (soloState.playing ? 18 : 6) + (duoOpt.partnerSpeaking ? 9 : 0);

      const soloRoot = document.getElementById('view-solo');
      const style = soloRoot ? getComputedStyle(soloRoot) : null;
      const colA = style?.getPropertyValue('--mood-a').trim() || '#ff2e63';
      const colB = style?.getPropertyValue('--mood-b').trim() || '#38f9d7';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 3 layered Awwwards-style fluid harmonic audio ribbons between both listeners
      for (let layer = 0; layer < 3; layer += 1) {
        const amp = ampBase * (1 - layer * 0.22);
        const freq = 0.036 + layer * 0.012;
        const phase = t * (1 + layer * 0.35) + layer * 1.3;

        const grad = ctx.createLinearGradient(x0, midY, x1, midY);
        grad.addColorStop(0, '#ff2e63');
        grad.addColorStop(0.5, layer === 0 ? colA : '#a855f7');
        grad.addColorStop(1, colB);

        ctx.beginPath();
        for (let i = 0; i <= 48; i += 1) {
          const u = i / 48;
          const envelope = Math.sin(u * Math.PI);
          const px = x0 + span * u;
          const py =
            midY +
            Math.sin(u * span * freq + phase) * amp * envelope +
            Math.cos(u * span * 0.02 - phase * 0.8) * (amp * 0.32) * envelope;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = grad;
        ctx.globalAlpha = layer === 0 ? 0.88 : 0.38;
        ctx.lineWidth = layer === 0 ? 2.6 : 1.5;
        ctx.stroke();
      }

      // Bidirectional floating musical particles & notes surfing between You and Aria
      for (const p of notes) {
        p.progress += p.speed * p.dir * (soloState.playing ? 1.5 * soloState.rate : 0.45);
        if (p.progress > 1) p.progress = 0;
        if (p.progress < 0) p.progress = 1;

        const u = p.progress;
        const envelope = Math.sin(u * Math.PI);
        const px = x0 + span * u;
        const py =
          midY +
          p.lane * 11 * envelope +
          Math.sin(u * Math.PI * 3 + t * 1.2) * (ampBase * 0.55) * envelope;

        ctx.globalAlpha = 0.25 + envelope * 0.72;
        ctx.fillStyle = p.dir > 0 ? '#ff6b93' : colB;
        if (p.glyph === '•') {
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.font = `700 ${p.size}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(p.glyph, px - 4, py + 4);
        }
      }

      // Traveling Song Orb gliding continuously from listener to listener
      const travelU = 0.5 + 0.5 * Math.sin(t * 0.72);
      const env = Math.sin(travelU * Math.PI);
      const orbX = x0 + span * travelU;
      const orbY = midY + Math.sin(t * 1.44) * 14 * env - 6;

      ctx.globalAlpha = 0.48;
      const halo = ctx.createRadialGradient(orbX, orbY, 2, orbX, orbY, 30);
      halo.addColorStop(0, colB);
      halo.addColorStop(0.55, '#ff2e63');
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      orb.style.left = `${orbX.toFixed(1)}px`;
      orb.style.top = `${orbY.toFixed(1)}px`;
      orb.style.transform = `translate(-50%, -50%) scale(${(0.94 + env * 0.16).toFixed(2)})`;

      // Subtle eye-tracking of both characters following the song orb
      const lookShift = (travelU - 0.5) * 2.4;
      stage.querySelectorAll('.gaze-pupil--left').forEach((pupil) => {
        pupil.setAttribute('transform', `translate(${(lookShift + 0.6).toFixed(2)}, 0)`);
      });
      stage.querySelectorAll('.gaze-pupil--right').forEach((pupil) => {
        pupil.setAttribute('transform', `translate(${(lookShift - 0.6).toFixed(2)}, 0)`);
      });
    }
    requestAnimationFrame(draw);
  }

  draw();
})();

renderSoloPlayerUi();
render();
