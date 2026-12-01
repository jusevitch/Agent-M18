# GitHub handoff

One source tree generates the Linux, macOS and Windows archives. Shared state, rendering policy and transport are in `runtime/`; native renderers and activation adapters stay separate in that directory. The generated `dist/` tree and local device state do not belong in version control. Windows is experimental and still needs a native test on real hardware.

## First private push

Create an empty **private** GitHub repository. Do not initialize it with a README, license or .gitignore because this checkout already has history.

```bash
git status --short --branch
git remote -v
git remote add origin git@github.com:OWNER/REPO.git
git push -u origin main
```

Use a verified HTTPS remote instead if that is how your GitHub authentication is configured. Never embed credentials in the remote address. Do not force-push into a remote that already has commits. No source has been pushed by preparing this checkout.

After the first push, inspect the three-platform build checks under Actions and keep PRs small and reviewable. Main contains the original Linux history plus separate commits for the macOS port and subsequent fixes. Build from a clean checkout with Node 22 or newer: `npm test` on Linux, then `npm run build`. See [BUILD.md](BUILD.md) for the complete validation scope.

## Before making it public

The project's license is not selected. Confirm ownership and any institutional obligations, decide the project license, review all Git history for disclosure, and complete native acceptance before publishing packages. See [LICENSE-PENDING.md](../LICENSE-PENDING.md) and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). The independently installed OpenDeck/M18 device plugin and Herdr are not bundled.
