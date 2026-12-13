---
"@headless-tree/core": patch
---

Fix a crash when the `hotkeys` config overrides only some fields of a built-in hotkey (e.g. `{ focusNextItem: { preventDefault: false } }`) or sets one to `undefined`. Each hotkey is now merged with its preset before matching, so a partial override keeps the preset's key combination (#126).
