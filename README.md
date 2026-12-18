# VRCXtra

VRCXtra is my personal fork of VRCX, built for my own setup. Changes land as I need them and may drift or lag behind upstream. If you want the standard app, use upstream VRCX. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

## What's different

- Update checks and release links point to this fork.
- API calls run through a per-endpoint rate-limited queue with automatic backoff on VRChat rate limits.
- First launch copies your existing database to a new file and adds missing indexes without touching the original.
- Keeps history VRChat overwrites or removes (bios, pronouns, tags, badges, seen avatars, favorite changes, past friend requests, and invite replies) in the user dialog and favorites.
- Adds three pages under Tools: Instance Browser, Instance Log, and Who You Meet (familiar faces, friend meetups, time online together, and vote kicks).
- Adds extra info to dialogs, including avatar analysis cards, a group's next event, user subscription status, and faces of the people in instance dialogs.
- Ported to TypeScript, switched image handling from ImageSharp to SkiaSharp, moved C# projects under `src`, and tightened CI lint checks.

## Install

Download `VRCXtra_<version>_Setup_x64.exe` or the portable zip from [Releases](https://github.com/RealWhyKnot/VRCX/releases). Prebuilt macOS releases aren't published because GitHub's hosted macOS runners don't have enough capacity. If you're on macOS, [build from source](CONTRIBUTING.md#building-on-macos).

## Building

See [Building and testing](CONTRIBUTING.md#building-and-testing).

## License

MIT, same as upstream. See [LICENSE](LICENSE).
