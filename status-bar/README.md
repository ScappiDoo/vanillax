# status-bar

A Claude Code mod that adds one bar above the prompt box: rings for context-window fill and your 5-hour and 7-day usage, the prompt cache state (warm with minutes left, or cold), and a Master prompt button that rewrites your draft into a stronger, more ambitious prompt and puts it back in the box for you to review. An Undo button restores the original draft. The gauges read Claude Code's own numbers and make no model calls; only pressing Master prompt calls the model.

Install: copy this folder somewhere, then `claude --plugin-dir <folder>` (or add it to a marketplace and `/plugin install`).
