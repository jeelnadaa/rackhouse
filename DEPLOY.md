# Putting Rackhouse online

One small Node program serves the website and runs the parties. It needs no database.

## Try the finished version on this computer

```powershell
pnpm install
```

```powershell
pnpm build
```

```powershell
pnpm start
```

Then open <http://localhost:8787>. A phone on the same Wi-Fi can use this computer's address instead of `localhost`.

## Put it on the internet

Any host that runs a container and allows WebSockets will do. You need an account with one, which only you can create.

1. Point the host at this repository. It will find the `Dockerfile`.
2. Set the port to **8080**.
3. Add a small disk (1 GB is plenty) at **/data**, so matches survive a restart. Without it everything works, but a restart ends any match being played.
4. Run **one** copy only. A party lives in the memory of the copy that started it.
5. Turn on HTTPS. Hosts normally do this for you. Phones need it for sharing and for playing offline.

| Setting | Meaning | Usual value |
|---|---|---|
| `PORT` | Where it listens | `8080` in the container, `8787` otherwise |
| `DATA_DIR` | Where running matches are kept | `/data` |
| `TRUST_PROXY` | Set to `1` behind a host's proxy, so limits count each visitor separately | `1` |
| `JOINS_PER_MINUTE` | How often one address may open or join a party | leave out |

**Size:** 200 matches at once ran on one desktop computer with a typical answer in 3 ms. The smallest paid server from most hosts is enough for a group of friends.

**Website only:** `apps/web/dist` also works on any static host. Everything runs except parties.
