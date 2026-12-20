# Advanced edition snapshot

Tag **advanced-v0.6.3-pre.1** on **advanced-edition** starts from the GitHub 0.6.2 source at a6c181a. This is a development checkpoint before the browser pivot. The Windows installer remains 0.6.2.

The checkpoint includes the seven clans, four ages, food, wood, gold and stone, villager-built landmarks, research, the Windows and Rust projects, LAN support, the desktop relay and its SQL, chat, taunts, replays and match reports. It includes the latest local battlefield HUD, Classic RTS controls, control groups and minimap adjustments, and the Ages tab for testing slower solo and Sandbox progression. Multiplayer keeps the 0.6.2 timing.

The original working directory and installed game remain in place. A separate local archive named **Advanced Backup 0.6.3-pre.1** contains the release installers, ZIPs, original source tree, art review and audio workspaces, hosted source snapshot and deployment bundle. Its file manifest uses SHA-256. Generated licensed audio stays with those noncommercial builds. Credentials, live room data and package caches are outside this archive. The live Site was version 7 at the fork, with the existing desktop route. Restore that version separately if needed.

Use a separate Git worktree at the tag to revisit the game. On Node 24, install the locked packages with npm ci, then run npm test and npm run package. See offline/windows/app/README.md for the Windows shell. Use the saved installer for the exact 0.6.2 release.
