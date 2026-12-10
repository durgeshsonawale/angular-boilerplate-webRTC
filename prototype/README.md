# PeerStream Interactive UI Prototype

Standalone HTML/CSS/JS replica of the current Angular glassmorphism UI (`Home`, `1:1 Match`, `Topic Rooms`, and `About`) with a built-in state inspector dock so you can test and refine layouts, colors, and interactions before editing Angular code.

## How to Use

1. Open `prototype/index.html` directly in your browser (double-click it or drag it into Chrome/Edge — no `npm` or backend server required).
2. Explore the **Topic Rooms (Max 4)** feature:
   - Create a custom room with a topic, up to 3 tags, capacity (2–4 people), and Public/Invite-Only access.
   - Join an open room (`< 4/4`) or see full rooms (`4/4 Full`) disabled.
   - Inside a room, preview the 2×2 multi-peer video grid, open-seat placeholders, mic/camera/screen-share/raise-hand controls, participant strip, invite-link copy, and group chat.
3. Use the floating **PROTOTYPE** dock at the bottom to switch:
   - **Routes:** `Home`, `1:1 Chat`, `Topic Rooms`, `About`
   - **1:1 Call States:** `Idle`, `Searching`, `Connected`, `Disconnected`, `Remote Video`
   - **Room Grid Simulation:** `-Room Peer`, `+Room Peer`, `Fill 4/4`
4. Tweak CSS tokens in `prototype/styles.css` (`:root` variables) or markup in `prototype/index.html`, refresh the browser, and bring final changes into Angular/FastAPI when ready.
