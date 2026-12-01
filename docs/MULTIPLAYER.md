# Multiplayer (S01): see each other walk

Status: **S01 in progress, 2 December 2026.** Guests see each other walking around the town, each with a name above them. There is no voice, chat or sitting yet; those build on this foundation (S02–S07).

## How it works

- **Room server** (`server/`): a small Node program using Colyseus (MIT licence). It keeps one position per guest, checks every move (no teleports, nothing outside the town) and sends everyone's positions to everyone 12 times a second. A guest whose connection drops keeps their place for 20 seconds.
- **Browser** (`src/net/`): sends your position 12 times a second, only when it changes (plus a heartbeat once a second). Other guests are drawn 0.12 s in the past and placed between two updates ("interpolation"), so they move smoothly even when updates arrive unevenly.
- **Off by default.** Multiplayer only loads when the address ends with `?mp=1`. The normal town is unchanged: its code and screenshots are identical, and the multiplayer code (56 KB compressed) is downloaded only on demand.
- **One address.** The dev and preview servers forward `/mp` to the room server, so a phone or a tunnel needs only the town's address.

## Try it on this laptop

1. Once: `npm run mp:install` (installs the server's packages into `server/node_modules`).
2. Terminal 1: `npm run mp:server`.
3. Terminal 2: `npm run dev`.
4. Open `http://localhost:5173/?mp=1&name=Asha` in one window and `http://localhost:5173/?mp=1&name=Ben` in another. Press "Enter the town" in both. The status at the bottom says "connected · 2 in town".

## With a phone or second laptop on the same Wi-Fi (S01.5)

1. As above, but start the town with `npm run dev -- --host`. Vite prints a "Network" address such as `http://192.168.1.5:5173/`.
2. On the phone, open that address with `?mp=1&name=YourName` at the end.
3. Windows may ask whether Node.js can use the network: allow it for **private** networks only.

## With a friend elsewhere (free tunnel)

1. Install `cloudflared` (free; Apache-2.0 licence; no account needed for quick tunnels).
2. With the town and the room server running: `cloudflared tunnel --url http://localhost:5173`.
3. It prints an address like `https://something.trycloudflare.com`. Send your friend that address with `?mp=1&name=Friend`.
4. Limits: the address changes every time; there is no uptime guarantee, and your laptop must stay awake. Good for tests, not for an event. Real hosting is D01.

## Measured so far

| What | Result | How |
|---|---|---|
| Two browsers see each other; positions match | Pass | `tests/e2e/multiplayer.spec.ts` (MP-08) |
| A dropped guest reconnects as the same person | Pass, back in about 0.2 s | `tests/unit/net-server.test.ts` (MP-06) |
| Teleports and out-of-town positions refused | Pass | MP-02, MP-05 |
| 30 simulated guests walking for 65 s | Server CPU 7–9% of one core; about 12 KB/s download per guest; round trip median 2 ms (same machine) | `node tools/mp/bots.ts 30 65` |
| Real network round trip (Wi-Fi, remote friend) | Not measured yet | S01.5 / S01.6 |

## Known limits

- **Simple figures** for everyone, all looking alike apart from the name. Real avatars and clothing come with P01/P06.
- **Names** come from the address (`&name=`). A proper entry screen comes with S03 (guest entry).
- **Arrivals** are placed around the welcome garden so they don't stand on top of each other.
- **One room** for the whole town, up to 50 guests (the event size we plan for).
- The server trusts positions within running speed. It does not yet check walls (a determined cheat could walk through a building), which is acceptable for now.
