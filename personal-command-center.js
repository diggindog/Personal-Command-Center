/** Personal Command Center v0.2.0 — Home Assistant dashboard cards.
 * All entity selections are supplied by the local Lovelace configuration.
 * Calendar requests stay inside the signed-in Home Assistant instance.
 */
(() => {
  'use strict';
  const TAG = 'personal-command-center-card';
  const MODES = ['metrics', 'health', 'attention'];
  const defaults = { title: 'Command Center', mode: 'metrics', entities: [], columns: 2, healthy_above: 85, warning_above: 60 };
  const unavailable = state => !state || ['unknown', 'unavailable'].includes(state.state);
  const numeric = state => !unavailable(state) && String(state.state).trim() !== '' && Number.isFinite(Number(state.state));
  const element = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = String(text);
    if (cls) el.className = cls;
    return el;
  };
  function normalize(config) {
    const result = { ...defaults, ...config };
    if (!MODES.includes(result.mode)) throw new Error('Choose metrics, health or attention mode.');
    if (!Array.isArray(result.entities) || result.entities.some(id => typeof id !== 'string')) throw new Error('Entities must be a list of entity IDs.');
    result.entities = [...new Set(result.entities.filter(Boolean))];
    result.columns = Math.min(4, Math.max(1, Math.round(Number(result.columns) || 2)));
    for (const key of ['healthy_above', 'warning_above']) {
      result[key] = Number(result[key]);
      if (!Number.isFinite(result[key]) || result[key] < 0 || result[key] > 100) throw new Error('Health thresholds must be between 0 and 100.');
    }
    if (result.warning_above > result.healthy_above) throw new Error('Warning threshold must not exceed healthy threshold.');
    return result;
  }
  class CommandCenterCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      const style = element('style', `
        :host { display:block; container-type:inline-size; }
        ha-card { padding:16px; box-sizing:border-box; height:100%; }
        h2 { font-size:var(--ha-font-size-l, 18px); font-weight:600; margin:0 0 14px; }
        .grid { display:grid; grid-template-columns:repeat(var(--pcc-columns), minmax(0,1fr)); gap:10px; }
        .item { text-align:left; min-width:0; padding:12px; border-radius:10px; border:1px solid var(--divider-color); background:var(--secondary-background-color); color:var(--primary-text-color); font:inherit; cursor:pointer; }
        .item:hover { border-color:var(--primary-color); }
        .item:focus-visible { outline:2px solid var(--primary-color); outline-offset:2px; }
        .label { display:block; color:var(--secondary-text-color); font-size:12px; overflow-wrap:anywhere; }
        .value { display:block; font-size:20px; font-weight:600; line-height:1.35; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
        .good { color:var(--success-color, #39865b); } .warn { color:var(--warning-color, #b47814); } .bad { color:var(--error-color, #d14949); }
        .track { display:block; height:6px; background:var(--divider-color); border-radius:6px; margin-top:8px; overflow:hidden; }
        .fill { display:block; height:100%; background:currentColor; border-radius:6px; }
        .empty { color:var(--secondary-text-color); margin:0; }
        @container (max-width: 480px) { .grid { grid-template-columns:repeat(var(--pcc-narrow-columns), minmax(0,1fr)); } }
        @container (max-width: 290px) { .grid { grid-template-columns:1fr; } }
      `);
      this._card = element('ha-card');
      this.shadowRoot.append(style, this._card);
    }
    static getStubConfig() { return { ...defaults, entities: [] }; }
    // Native HA form: entity selections are saved in this dashboard, not the JS.
    static getConfigForm() {
      return { schema: [
        { name: 'title', selector: { text: {} } },
        { name: 'mode', selector: { select: { options: MODES.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) } } },
        { name: 'entities', selector: { entity: { multiple: true } } },
        { name: 'columns', selector: { number: { min: 1, max: 4, step: 1, mode: 'box' } } },
        { name: 'healthy_above', selector: { number: { min: 0, max: 100, mode: 'box' } } },
        { name: 'warning_above', selector: { number: { min: 0, max: 100, mode: 'box' } } }
      ], computeLabel: schema => ({title:'Title', mode:'Display mode', entities:'Entities (local configuration)', columns:'Columns', healthy_above:'Healthy score at or above', warning_above:'Warning score at or above'})[schema.name] };
    }
    setConfig(config) { this._config = normalize(config); this._render(); }
    set hass(hass) {
      const previous = this._hass;
      this._hass = hass;
      // Avoid replacing the DOM for unrelated entity changes.
      if (!previous || !this._config || this._config.entities.some(id => previous.states[id] !== hass.states[id])) this._render();
    }
    getCardSize() { return 1 + Math.ceil((this._config?.entities.length || 1) / (this._config?.columns || 2)); }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }
    _render() {
      if (!this._config || !this._card) return;
      const c = this._config;
      this._card.replaceChildren();
      if (c.title) this._card.append(element('h2', c.title));
      if (!c.entities.length) { this._card.append(element('p', 'Select entities in the card editor to get started.', 'empty')); return; }
      if (!this._hass) { this._card.append(element('p', 'Waiting for Home Assistant…', 'empty')); return; }
      const grid = element('div', undefined, 'grid');
      grid.style.setProperty('--pcc-columns', c.columns);
      grid.style.setProperty('--pcc-narrow-columns', Math.min(2, c.columns));
      for (const id of c.entities) {
        const state = this._hass.states[id];
        const missing = unavailable(state);
        const isNumber = numeric(state);
        const number = isNumber ? Number(state.state) : NaN;
        // Attention is for numeric issue counters. Unknown/non-numeric/negative values remain visible.
        if (c.mode === 'attention' && isNumber && number === 0) continue;
        const item = element('button', undefined, 'item');
        item.type = 'button';
        const label = state?.attributes?.friendly_name || id;
        item.append(element('span', label, 'label'));
        const unit = state?.attributes?.unit_of_measurement;
        const raw = missing ? (state ? state.state : 'Not found') : (this._hass.formatEntityState?.(state) ?? `${state.state}${unit ? ' ' + unit : ''}`);
        const validScore = isNumber && number >= 0 && number <= 100;
        const color = missing ? 'warn' : c.mode === 'health' ? (!validScore ? 'warn' : number >= c.healthy_above ? 'good' : number >= c.warning_above ? 'warn' : 'bad') : c.mode === 'attention' ? 'warn' : '';
        item.append(element('span', c.mode === 'health' && !validScore && !missing ? `${raw} · invalid score` : raw, `value ${color}`));
        if (c.mode === 'health' && validScore) {
          const track = element('span', undefined, `track ${color}`);
          const fill = element('span', undefined, 'fill');
          fill.style.width = `${number}%`;
          track.setAttribute('aria-hidden', 'true'); track.append(fill); item.append(track);
        }
        item.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true })));
        grid.append(item);
      }
      this._card.append(grid.childElementCount ? grid : element('p', 'No active items in the configured counters.', 'empty'));
    }
  }
  if (!customElements.get(TAG)) customElements.define(TAG, CommandCenterCard);
  window.customCards = window.customCards || [];
  if (!window.customCards.some(card => card.type === TAG)) window.customCards.push({ type: TAG, name: 'Personal Command Center', description: 'Configurable metrics, health scores and attention counters.', preview: true });

  const RECAP_TAG = 'personal-command-recap-card';
  const RECAP_DEFAULTS = {
    title: 'Daily recap',
    calendars: [],
    household_entities: [],
    chore_entities: [],
    chore_exclusion_entity: '',
    max_events: 8,
    show_calendar_names: false,
  };
  const REFRESH_INTERVAL = 120_000;
  const ACTIVE_CHORES = new Set(['overdue', 'due', 'pending', 'claimed']);
  const DAY = 86_400_000;

  function recapConfig(config) {
    const result = { ...RECAP_DEFAULTS, ...config };
    for (const key of ['calendars', 'household_entities', 'chore_entities']) {
      if (!Array.isArray(result[key]) || result[key].some(id => typeof id !== 'string')) {
        throw new Error(`${key} must be a list of entity IDs.`);
      }
      result[key] = [...new Set(result[key].filter(Boolean))];
    }
    if (result.calendars.some(id => !/^calendar\.[a-z0-9_]+$/.test(id))) {
      throw new Error('Select calendar entities for the agenda.');
    }
    const limit = Number(result.max_events);
    result.max_events = Number.isFinite(limit) && limit > 0 ? Math.min(30, Math.floor(limit) || 1) : 8;
    return result;
  }

  function homeDay(now, timeZone) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const dateKey = instant => {
      const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
      return `${parts.year}-${parts.month}-${parts.day}`;
    };
    const key = dateKey(now);
    const nominal = Date.parse(`${key}T00:00:00Z`);
    const next = new Date(nominal + DAY).toISOString().slice(0, 10);

    // Find the first instant on each local date. A day can run for 23 or 25 hours.
    function boundary(date, approximate) {
      let lower = approximate - DAY;
      let upper = approximate + DAY;
      while (upper - lower > 1) {
        const middle = Math.floor((lower + upper) / 2);
        if (dateKey(middle) < date) lower = middle;
        else upper = middle;
      }
      return new Date(upper).toISOString();
    }
    return { key, start: boundary(key, nominal), end: boundary(next, nominal + DAY) };
  }

  function readEvent(event, calendar, day) {
    const allDay = typeof event?.start?.date === 'string';
    const start = allDay ? event.start.date : event?.start?.dateTime;
    const end = allDay ? event?.end?.date : event?.end?.dateTime;
    if (allDay) {
      if (start > day.key || (end ? end <= day.key : start !== day.key)) return null;
    } else {
      const begins = Date.parse(start);
      const ends = Date.parse(end);
      if (!Number.isFinite(begins) || begins >= Date.parse(day.end) ||
        (begins < Date.parse(day.start) && !(ends > Date.parse(day.start)))) return null;
    }
    return { allDay, start, end, calendar, title: event.summary || 'Untitled event' };
  }

  class RecapCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._revision = 0;
      this._card = element('ha-card');
      this.shadowRoot.append(element('style', `
        :host { display:block; }
        ha-card { padding:16px; color:var(--primary-text-color); overflow:hidden; }
        h2 { margin:0; font-size:var(--ha-font-size-l, 19px); font-weight:650; }
        h3 { margin:0 0 6px; font-size:14px; font-weight:650; }
        .date, .secondary { color:var(--secondary-text-color); font-size:13px; }
        .date { margin:4px 0 0; }
        section { margin-top:16px; border-top:1px solid var(--divider-color); padding-top:12px; }
        ul { margin:0; padding:0; list-style:none; }
        li + li { border-top:1px solid var(--divider-color); }
        .row { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 42%); align-items:center; gap:10px; padding:8px 4px; min-height:44px; box-sizing:border-box; overflow-wrap:anywhere; }
        button.row { width:100%; border:0; color:inherit; background:transparent; text-align:left; cursor:pointer; font:inherit; }
        button.row:hover { background:var(--secondary-background-color); }
        button.row:focus-visible { outline:2px solid var(--primary-color); outline-offset:-2px; }
        .value { text-align:right; font-size:13px; font-variant-numeric:tabular-nums; }
        .time { color:var(--primary-color); }
        .source { display:block; margin-top:2px; }
        .notice { color:var(--secondary-text-color); margin:6px 0 0; overflow-wrap:anywhere; }
      `), this._card);
    }

    static getStubConfig() {
      return recapConfig({});
    }

    static getConfigForm() {
      return {
        schema: [
          { name: 'title', selector: { text: {} } },
          { name: 'calendars', selector: { entity: { multiple: true, filter: [{ domain: 'calendar' }] } } },
          { name: 'household_entities', selector: { entity: { multiple: true } } },
          { name: 'chore_entities', selector: { entity: { multiple: true, filter: [{ domain: 'sensor' }] } } },
          { name: 'chore_exclusion_entity', selector: { entity: { filter: [{ domain: 'sensor' }] } } },
          { name: 'max_events', selector: { number: { min: 1, max: 30, step: 1, mode: 'box' } } },
          { name: 'show_calendar_names', selector: { boolean: {} } },
        ],
        computeLabel: field => ({
          title: 'Title',
          calendars: 'Calendars for today',
          household_entities: 'Household highlights (dinner, weather, lists)',
          chore_entities: 'Chore status sensors',
          chore_exclusion_entity: 'Optional chore skip sensor',
          max_events: 'Maximum events',
          show_calendar_names: 'Show calendar names',
        })[field.name],
      };
    }

    setConfig(config) {
      const previous = this._config;
      this._config = recapConfig(config);
      if (previous?.calendars.join() !== this._config.calendars.join()) {
        this._resetAgenda();
        this._refresh();
      }
      this._render();
    }

    set hass(hass) {
      const previous = this._hass;
      this._hass = hass;
      const zoneChanged = previous?.config?.time_zone !== hass.config?.time_zone;
      if (zoneChanged) this._resetAgenda();
      if (this.isConnected && (!this._day || !previous || zoneChanged)) this._refresh();
      const ids = this._config
        ? [...this._config.household_entities, ...this._config.chore_entities,
            ...this._config.calendars, this._config.chore_exclusion_entity].filter(Boolean)
        : [];
      if (!previous || zoneChanged || ids.some(id => previous.states[id] !== hass.states[id])) this._render();
    }

    connectedCallback() {
      this._refresh();
      this._timer = setInterval(() => this._refresh(), REFRESH_INTERVAL);
    }

    disconnectedCallback() {
      clearInterval(this._timer);
      this._resetAgenda();
    }

    getCardSize() { return 4; }
    getGridOptions() { return { columns: 12, rows: 'auto' }; }

    _resetAgenda() {
      this._revision += 1;
      this._loading = false;
      this._day = null;
      this._agenda = null;
    }

    async _refresh() {
      if (!this.isConnected || !this._hass || !this._config || this._loading) return;
      const hass = this._hass;
      const { calendars } = this._config;
      const day = homeDay(Date.now(), hass.config?.time_zone);
      if (this._day?.key !== day.key) this._agenda = null;
      this._day = day;
      this._render();
      if (!calendars.length) return;

      this._loading = true;
      const revision = this._revision;
      const query = new URLSearchParams({ start: day.start, end: day.end });
      const results = await Promise.allSettled(calendars.map(async id => {
        const events = await hass.callApi('GET', `calendars/${id}?${query}`);
        if (!Array.isArray(events)) throw new Error('Invalid calendar response');
        return events.map(event => readEvent(event, id, day)).filter(Boolean);
      }));
      // A previous request must never render after a config change or navigation.
      if (revision !== this._revision) return;
      this._loading = false;
      const events = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
      events.sort((left, right) => Number(right.allDay) - Number(left.allDay) ||
        (left.allDay ? left.start.localeCompare(right.start) : Date.parse(left.start) - Date.parse(right.start)) ||
        left.title.localeCompare(right.title));
      this._agenda = { events, failed: results.filter(result => result.status === 'rejected').length };
      this._render();
    }

    _section(label) {
      const section = element('section');
      section.append(element('h3', label));
      this._card.append(section);
      return section;
    }

    _entityRow(id, state) {
      const row = element('button', undefined, 'row');
      row.type = 'button';
      const label = state?.attributes?.friendly_name || id;
      const value = state ? (this._hass.formatEntityState?.(state) ?? state.state) : 'Not found';
      row.append(element('span', label), element('span', value, 'value'));
      row.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', {
        detail: { entityId: id }, bubbles: true, composed: true,
      })));
      const item = element('li');
      item.append(row);
      return item;
    }

    _renderAgenda() {
      const section = this._section('Today’s calendar');
      const agenda = this._agenda;
      if (!agenda) {
        section.append(element('p', 'Loading calendar…', 'notice'));
        return;
      }
      if (agenda.failed) {
        section.append(element('p', `${agenda.failed} calendar source(s) could not be loaded.`, 'notice'));
      }
      if (!agenda.events.length) {
        if (agenda.failed < this._config.calendars.length) {
          section.append(element('p', 'No events today in the calendars loaded.', 'notice'));
        }
        return;
      }

      const list = element('ul');
      const time = new Intl.DateTimeFormat(this._hass.language, {
        timeZone: this._hass.config?.time_zone, hour: 'numeric', minute: '2-digit',
      });
      for (const event of agenda.events.slice(0, this._config.max_events)) {
        const item = element('li', undefined, 'row');
        const label = element('span', event.title);
        if (this._config.show_calendar_names) {
          const source = this._hass.states[event.calendar]?.attributes?.friendly_name || event.calendar;
          label.append(element('span', source, 'secondary source'));
        }
        let when = 'All day';
        if (!event.allDay) {
          when = Date.parse(event.start) < Date.parse(this._day.start) ? 'Ongoing' : time.format(new Date(event.start));
        }
        item.append(label, element('span', when, 'value time'));
        list.append(item);
      }
      section.append(list);
      const remaining = agenda.events.length - this._config.max_events;
      if (remaining > 0) section.append(element('p', `+${remaining} more today`, 'notice'));
    }

    _render() {
      if (!this._config) return;
      this._card.replaceChildren();
      if (this._config.title) this._card.append(element('h2', this._config.title));
      if (!this._hass) {
        this._card.append(element('p', 'Waiting for Home Assistant…', 'notice'));
        return;
      }
      const date = new Intl.DateTimeFormat(this._hass.language, {
        timeZone: this._hass.config?.time_zone, dateStyle: 'full',
      });
      this._card.append(element('p', date.format(new Date()), 'date'));
      const { calendars, household_entities, chore_entities } = this._config;
      if (calendars.length) this._renderAgenda();
      if (household_entities.length) {
        const list = element('ul');
        for (const id of household_entities) list.append(this._entityRow(id, this._hass.states[id]));
        this._section('Household').append(list);
      }
      if (chore_entities.length) {
        const list = element('ul');
        const exclusions = this._hass.states[this._config.chore_exclusion_entity]?.attributes?.excluded_chores;
        const skipped = new Set(Array.isArray(exclusions) ? exclusions : []);
        for (const id of chore_entities) {
          if (skipped.has(id)) continue;
          const state = this._hass.states[id];
          if (unavailable(state) || ACTIVE_CHORES.has(state.state)) list.append(this._entityRow(id, state));
        }
        this._section('Chores').append(list.childElementCount ? list :
          element('p', 'No open chores among the selected sensors.', 'notice'));
      }
      if (!calendars.length && !household_entities.length && !chore_entities.length) {
        this._card.append(element('p', 'Choose recap sources in the card editor.', 'notice'));
      }
    }
  }

  if (!customElements.get(RECAP_TAG)) customElements.define(RECAP_TAG, RecapCard);
  if (!window.customCards.some(card => card.type === RECAP_TAG)) {
    window.customCards.push({
      type: RECAP_TAG,
      name: 'Personal Command Center Recap',
      description: 'Today’s agenda, household highlights, and open chores.',
      preview: true,
    });
  }
})();
