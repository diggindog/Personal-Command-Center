# Personal Command Center

A responsive, administrator-focused Home Assistant dashboard for phone, tablet, and desktop. One JavaScript module registers both cards in the native card picker. The dashboard uses native Sections and inherits your current theme, including light and dark mode.

| View | Purpose |
| --- | --- |
| Overview | House status, key readings, and repairs at a glance |
| Recap | Today’s household agenda, dinner and other highlights, open chores, and a separate repairs panel |
| Controls | Room and device controls using native Home Assistant cards |
| System | Health scores, backup and infrastructure monitoring, and links to Repairs and Automations |

## Install

Use one resource registration for this repository. If upgrading from 0.1.0, replace the existing resource file and keep the existing card configurations. Card types and existing options are compatible.

### HACS

Add [diggindog/Personal-Command-Center](https://github.com/diggindog/Personal-Command-Center) to **HACS → Custom repositories** as **Dashboard**, then download it. Confirm its single JavaScript module is registered under **Settings → Dashboards → Resources**. The resource entry might be hidden until Advanced mode is enabled in your Home Assistant profile. HACS serves the installed file through its `/hacsfiles/` URL.

### One-folder install

1. Download `personal-command-center.js` from the repository revision you want to install.
2. Put it in `/config/www/personal-command-center/`.
3. Register `/local/personal-command-center/personal-command-center.js?v=0.2.0` as **JavaScript Module** under dashboard Resources. Change the version query after future manual updates.
4. Reload the browser or Companion App so it loads the new module. If setting up `www` for the first time, Home Assistant may need a restart to expose `/local/`.

### Create the dashboard

1. In **Settings → Dashboards**, create a new dashboard **from scratch**, enable **Admin only**, and give it a unique URL.
2. Open the new dashboard’s **Edit dashboard → ⋮ → Raw configuration editor**. Paste [examples/dashboard.yaml](examples/dashboard.yaml) into the new dashboard and save. For an existing dashboard, export its raw configuration before replacement.
3. Use **Edit dashboard** to change view names, move sections, set their desktop widths, add native Tile cards under Controls, and select entities in the custom card forms. The Recap is a top-level tab near Overview on every screen size.
4. Choose **Auto**, light, or dark appearance in your profile. Check the dashboard from an administrator account and verify your non-admin account cannot open the dashboard. Entity and service access is governed by Home Assistant account permissions.

The starter YAML contains empty entity selections. A populated private dashboard can use local IDs for ChoreOps, Mealie, Spook, and household equipment. Keep household IDs, calendar exports, credentials, and live dashboard exports outside this public repository.

## Card options

### Personal Command Center

Card type `custom:personal-command-center-card`.

| Field | Purpose |
| --- | --- |
| `title` | Optional heading |
| `mode` | Metrics displays entity states. Health scores numeric readings from 0 to 100. Attention surfaces nonzero issue counts and unreadable values. |
| `entities` | Entity selections saved in Home Assistant |
| `columns` | Maximum tile columns, 1–4. The card reduces columns as its container narrows. |
| `healthy_above`, `warning_above` | Inclusive health thresholds, defaulting to 85 and 60 |

Tapping an entity opens its Home Assistant details. Attention expects numeric counters such as a repair count. Put binary alert entities in Metrics or a native card.

### Personal Command Center Recap

Card type `custom:personal-command-recap-card`.

| Field | Purpose |
| --- | --- |
| `title` | Optional heading |
| `calendars` | One or more calendar entities. All-day events sort first, then timed events by start. |
| `household_entities` | Entity state snapshots such as tonight’s dinner, weather, or a list’s pending item count. |
| `chore_entities` | Chore status sensors. The list surfaces `pending`, `due`, `overdue`, `claimed`, and missing or unavailable sensors. Use the GUI to add any new chore sources. |
| `chore_exclusion_entity` | Optional sensor with an `excluded_chores` attribute containing entity IDs to omit. |
| `max_events` | Number of calendar events displayed, from 1 to 30. Default 8. |
| `show_calendar_names` | Include the source under each event. Default off. |

The Recap uses the Home Assistant server time zone, including daylight saving changes. It reads each selected calendar through the signed-in session every two minutes while the card is mounted. One failed calendar displays a notice while successful sources remain visible. The card honors the raw status from each selected chore sensor. Choose daily chores, or choose weekly chores whose sensors already reflect when the task is actionable. The card renders calendar titles without descriptions or locations. It stores no snapshots and sends no data to external services.

## Maintenance and version control

- `personal-command-center.js` is the editable source and the distributable module. There is no build or dependency installation.
- `hacs.json` identifies the one resource HACS installs.
- `examples/dashboard.yaml` is the generic, UI-importable layout. Move permanent generic layout changes back here without private entity IDs.
- `tests/card.test.cjs` covers configuration, calendar requests, day boundaries, read failures and stale responses using a simulated Home Assistant connection.
- Run `node --check personal-command-center.js` and `node --test tests/card.test.cjs`. Then verify the visual editors, calendar permissions, theme, and view layout in Home Assistant on phone and desktop.
- Use feature branches and pull requests. After the live checks, merge and tag the tested commit with its matching version. Publish a GitHub release if version selection in HACS is desired. Record changes in [CHANGELOG.md](CHANGELOG.md).

For a rollback, redownload the previous HACS version or restore the previous manual module and resource URL. Restore the dashboard export if it contains card types that need the newer module.

References for maintainers are the [Home Assistant custom card API](https://contributors.home-assistant.io/frontend/custom-ui/card/), [REST calendar endpoint](https://contributors.home-assistant.io/core/internals/rest-api/), [Sections view](https://www.home-assistant.io/dashboards/sections/), and [HACS Dashboard publishing requirements](https://www.hacs.dev/docs/publish/plugin/).
