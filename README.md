# Personal Command Center

A read-only, desktop-first Home Assistant dashboard card with a native visual editor, light/dark theme inheritance, and no external dependencies.

## Version 0.1.0 (initial development build)

- Metrics: configurable entity states in a compact grid.
- Health: numeric 0–100 scores with configurable thresholds and progress indicators. Works with Spook Happiness or other compatible sensors.
- Attention: numeric issue counters, hiding zeros and showing unavailable or invalid values instead of treating them as healthy.
- Click a tile to open Home Assistant's native entity details.

## Install (after publishing)

In HACS, open Custom repositories and add the repository URL as type Dashboard. Download Personal Command Center and reload your browser. Confirm the JavaScript module is registered in dashboard resources. No Home Assistant Core restart is required for normal frontend updates. Alternatively copy the JavaScript file into your local `www` directory and register its `/local/` URL as a JavaScript module in Settings > Dashboards > Resources.

Create an administrator-only dashboard with a native Sections view, add Personal Command Center from the card picker, and configure each card in its visual editor. Set its display mode and select local entities. Use separate cards for overview metrics, health scores, repair counts and infrastructure. Native Home Assistant calendar, weather, history and repair views can complement these cards.

## Privacy boundary

The repository contains only generic frontend code, documentation and tests. No household entity IDs, names, addresses, calendars, credentials, dashboard exports or server URLs belong in this repository. Entity selection is stored in the user's own Home Assistant dashboard configuration. The card reads states already supplied by Home Assistant; it does not transmit information to third parties or write to entities. Dashboard visibility is not an entity permission boundary; use appropriate Home Assistant account permissions. Never commit local dashboard exports. The ignore rules are a convenience, not a security guarantee.

## Configuration

| Field | Purpose |
|---|---|
| title | Optional heading |
| mode | metrics, health or attention |
| entities | Local entity selections; empty by default |
| columns | 1–4 tiles per row |
| healthy_above | Health score considered healthy (default 85) |
| warning_above | Health score considered warning (default 60) |

Generic starter configuration (no entity IDs):

```yaml
type: custom:personal-command-center-card
title: System Health
mode: health
entities: []
columns: 2
```

Attention mode expects numeric counters where zero means no issue. It is not a repair severity engine. Health mode expects scores on a 0–100 scale, not raw issue counts.

## Development and testing

Run `node --check personal-command-center.js` and `node --test tests/card.test.cjs`. The tests exercise registration, configuration validation and rendering behavior with simulated states, not a real Home Assistant frontend. Verify the card picker, visual editor, Sections layout, light/dark themes and entity dialog in Home Assistant before tagging a stable release.

Roadmap: dedicated navigation, reusable status cards, system administration, network and storage history, household management, and optional private briefing. New modules must preserve the privacy boundary.
