/** Personal Command Center v0.1.0 — Home Assistant dashboard card.
 * All entity selections are supplied by the local Lovelace configuration.
 * Read-only by design; no network requests or telemetry.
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
        :host { display:block; }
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
        @media(max-width:480px){ .grid { grid-template-columns:1fr; } }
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
})();
