<div align="center">

<img src="apps/client/public/revo-icon.svg" alt="REVO Logo" width="96" height="96" />

# revo.

**Lightweight, self-hosted voice, chat, Watch Party & CS2 Pick'Em platform — built for squads.**

[![Release](https://img.shields.io/badge/release-v0.1.4-8b5cf6?style=for-the-badge)](https://github.com/vncsrmro/revo/releases/tag/v0.1.4)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=for-the-badge)](LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2%20%2B%20Rust-f97316?style=for-the-badge&logo=tauri&logoColor=white)](apps/desktop-tauri)
[![React](https://img.shields.io/badge/React-TypeScript-38bdf8?style=for-the-badge&logo=react&logoColor=white)](apps/client)
[![WebRTC](https://img.shields.io/badge/WebRTC-Mediasoup-ec4899?style=for-the-badge)](apps/server)

</div>

---

## ✨ Features by Category

### 🎙️ Voice & Real-Time Communication
- **Low-latency WebRTC voice & video** powered by Mediasoup (`apps/server`)
- **Built-in noise suppression** (RNNoise & DTLN) and configurable noise gate
- **Screen sharing** with hardware acceleration kept enabled (NVENC / AMF) so FPS stays high in competitive games

### ⚡ Native Desktop App (`apps/desktop-tauri` — Tauri v2 + Rust)
- **Ultra-lightweight installer** (~2.3 MiB NSIS bundle vs 120+ MiB Electron)
- **Discord-style dynamic system tray** — live icons & menu state for *In Call*, *Speaking*, *Mic Muted*, and *Deafened*
- **Native Win32 global hotkeys & Push-to-Talk (PTT)** in Rust (`GetAsyncKeyState`) — works reliably in fullscreen DirectX/Vulkan games (CS2, Valorant, etc.)
- **Instant branded splash screen** — zero blank/black startup flash

### 📺 Watch Party (`!play` / `!stop`)
- **Zero-screenshare group watching** for YouTube, Twitch, and Kick
- **Single persistent player host** — docks seamlessly inside the voice call grid like a screenshare and smoothly transitions to **Picture-in-Picture (PiP)** when switching to text channels, with zero reloads and continuous audio
- **Free drag-resize** + quick `P / M / G` presets in text channels

### 🏆 CS2 Major Pick'Em
- **Built-in Swiss bracket & Playoffs Pick'Em** tied to each member's profile
- **Drag-and-Drop & 1-click picking** directly inside the `3x0`, `3x1 / 3x2`, and `0x3` bracket boxes
- **Live server leaderboard, medals & hit/miss indicators** (✅ / ❌)

### 🧩 Self-Hosted & Modular
- **Docker-ready** server with SQLite persistence
- **Plugin support** (Soundboard, Music Bot, IPTV) with zero external marketplace clutter

---

## 🚀 Quick Start

### 1. Server & Web Client
```bash
bun install
bun run dev
```

### 2. Desktop App (Windows — Tauri v2 / Rust)
```bash
cd apps/desktop-tauri
npm install
# Set your self-hosted REVO server URL before building:
# REVO_SERVER_URL=https://your-server.example.com
npm run tauri build
```

---

## 📁 Repository Structure

```text
revo/
├── apps/
│   ├── client/          # React + TypeScript + Vite web interface
│   ├── server/          # Bun + Mediasoup + SQLite backend
│   └── desktop-tauri/   # Native Rust + Tauri v2 desktop app
├── packages/
│   ├── shared/          # Shared types & desktop bridge protocol
│   └── ui/              # Shared UI component library
├── Dockerfile
└── LICENSE
```

---

## 📄 License

Licensed under the [MIT License](LICENSE).
