---
"@wompikit/fraud-rules": patch
---

`VelocityTracker.count` now scans the full event list instead of stopping at the first out-of-window timestamp. Previously, an in-window event recorded before a stale one (replay, backfill or distributed sources with out-of-order timestamps) was undercounted, which could prevent `isExceeded` from triggering.
