---
"@wompikit/react": minor
---

`WompiThreeDsChallenge` no longer trusts 3DS bridge messages from arbitrary origins:

- The `WOMPI_3DS_COMPLETE` message is only accepted when `event.origin` matches the expected ACS origin **and** `event.source` is the challenge iframe's `contentWindow`. Previously any page able to `postMessage` to the window could fake a successful 3DS authentication and trigger `onSuccess()`.
- New optional `expectedOrigin` prop for out-of-iframe redirect bridges. Its default is the origin of `challengeUrl` (relative URLs resolve against the app origin), so no configuration is needed for the common case.
- (Minor bump: new public prop; the new default intentionally ignores messages that used to be accepted.)
