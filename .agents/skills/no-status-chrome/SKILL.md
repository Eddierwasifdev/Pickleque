---
name: no-status-chrome
description: >-
  Avoid decorative status pills, live badges, and realtime tags in openqueue UI.
  Use when building or editing React/CSS frontend, session pages, leaderboards,
  court cards, headers, or any labels like Active, Live, Real time, Online.
---

# No status chrome

Do not add decorative status indicators that restate the obvious.

## Forbidden patterns

- Pills/badges/tags next to titles: `Active`, `Live`, `Real time`, `Online`, `Synced`
- Dot + uppercase label chrome (green pulse dots in pill shells)
- Classes like `active-tag`, `leaderboard-live`, `live-pill`, `status-badge` for non-action UI

## Prefer instead

- Let live data speak for itself (scores, queue length, match state)
- Put useful detail in supporting copy under the heading when needed
- Use status only when the user must choose or act on a real state change

## Examples

Bad:
```tsx
<h1>{session.name}</h1>
<span className="active-tag"><i /> Active</span>
```

```tsx
<h2>Leaderboard</h2>
<span className="leaderboard-live"><i /> Real time</span>
```

Good:
```tsx
<h1>{session.name}</h1>
<p>Doubles · First to 11 · 2 courts</p>
```

```tsx
<h2>Leaderboard</h2>
<p>Rankings update as matches finish.</p>
```
