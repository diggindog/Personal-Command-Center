const {test} = require('node:test');
const assert = require('node:assert/strict');
class FakeElement {
  constructor(){this.children=[];this.isConnected=true;this.style={setProperty(){}};}
  attachShadow(){return this.shadowRoot=new FakeElement();}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  setAttribute(){} addEventListener(){}
  get childElementCount(){return this.children.length;}
}
const registry = new Map();
global.HTMLElement=FakeElement;
global.document={createElement:()=>new FakeElement()};
global.customElements={get:key=>registry.get(key),define:(key, cls)=>registry.set(key,cls)};
global.window={};
require('../personal-command-center.js');
const Card=registry.get('personal-command-center-card');
const fixtureId=['sensor','fixture'].join('.');
const state=value=>({states:{[fixtureId]:{state:String(value),attributes:{friendly_name:'Fixture'}}}});
test('registered and empty stub',()=>{assert.equal(window.customCards.length,2);assert.deepEqual(Card.getStubConfig().entities,[]);assert.ok(Card.getConfigForm().schema.length);});
test('validation',()=>{const c=new Card();assert.throws(()=>c.setConfig({mode:'bad'}));assert.throws(()=>c.setConfig({entities:'bad'}));assert.throws(()=>c.setConfig({healthy_above:40,warning_above:60}));});
test('attention hides zero, shows positive and unavailable',()=>{const c=new Card();c.setConfig({mode:'attention',entities:[fixtureId]});c.hass=state(0);assert.match(c._card.children[1].textContent,/No active/);c.hass=state(2);assert.equal(c._card.children[1].children.length,1);c.hass=state('unavailable');assert.equal(c._card.children[1].children.length,1);});
test('health bar and missing entity',()=>{const c=new Card();c.setConfig({mode:'health',entities:[fixtureId]});c.hass=state(95);assert.equal(c._card.children[1].children[0].children[2].children[0].style.width,'95%');c.hass={states:{}};assert.equal(c._card.children[1].children[0].children[1].textContent,'Not found');});

const Recap = registry.get('personal-command-recap-card');
const fixtureCalendar = 'calendar.fixture';
const secondCalendar = 'calendar.second_fixture';
const fixtureHass = (callApi, states = {}) => ({
  config: { time_zone: 'America/Los_Angeles' },
  language: 'en-US',
  states,
  callApi,
});
const settle = () => new Promise(resolve => setImmediate(resolve));
const textOf = node => [node.textContent, ...node.children.map(textOf)].filter(Boolean).join(' ');

test('recap registration and visual editor fields', () => {
  assert.deepEqual(Recap.getStubConfig().calendars, []);
  assert.deepEqual(Recap.getConfigForm().schema.map(field => field.name), [
    'title', 'calendars', 'household_entities', 'chore_entities', 'chore_exclusion_entity',
    'max_events', 'show_calendar_names',
  ]);
  const recap = new Recap();
  assert.throws(() => recap.setConfig({ calendars: [fixtureId] }), /calendar entities/);
});

test('recap uses a 23-hour Home Assistant day on the spring DST change', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-03-08T16:00:00Z'));
  const recap = new Recap();
  recap.setConfig({ calendars: [fixtureCalendar, fixtureCalendar] });
  let requests = 0;
  recap.hass = fixtureHass(async (method, path) => {
    requests += 1;
    assert.equal(method, 'GET');
    assert.equal(path.split('?')[0], 'calendars/calendar.fixture');
    const query = new URLSearchParams(path.split('?')[1]);
    assert.equal(query.get('start'), '2026-03-08T08:00:00.000Z');
    assert.equal(query.get('end'), '2026-03-09T07:00:00.000Z');
    return [{ start: { date: '2026-03-08' }, end: { date: '2026-03-09' }, summary: 'All-day fixture' }];
  });
  await settle();
  assert.equal(requests, 1);
  assert.match(textOf(recap._card), /All-day fixture All day/);
});

test('recap keeps available calendar results and actionable chores after a source error', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-11-01T16:00:00Z'));
  const closed = 'sensor.fixture_complete';
  const recap = new Recap();
  recap.setConfig({
    calendars: [fixtureCalendar, secondCalendar],
    show_calendar_names: true,
    household_entities: ['sensor.fixture_dinner'],
    chore_entities: [fixtureId, closed, 'sensor.fixture_missing'],
  });
  recap.hass = fixtureHass(async (_method, path) => {
    if (path.includes(secondCalendar)) throw new Error('fixture unavailable');
    return [
      { start: { dateTime: '2026-11-01T18:30:00Z' }, summary: 'Timed fixture' },
      { start: { date: '2026-10-31' }, end: { date: '2026-11-02' }, summary: 'Multi-day fixture' },
      { start: { date: '2026-10-30' }, end: { date: '2026-11-01' }, summary: 'Expired fixture' },
    ];
  }, {
    [fixtureCalendar]: { attributes: { friendly_name: 'Calendar label' } },
    'sensor.fixture_dinner': { state: 'Pasta', attributes: { friendly_name: 'Dinner' } },
    [fixtureId]: { state: 'claimed', attributes: { friendly_name: 'Open chore' } },
    [closed]: { state: 'approved', attributes: { friendly_name: 'Closed chore' } },
  });
  await settle();
  const result = textOf(recap._card);
  assert.match(result, /1 calendar source/);
  assert.match(result, /Multi-day fixture Calendar label All day Timed fixture Calendar label 10:30 AM/);
  assert.match(result, /Dinner Pasta/);
  assert.match(result, /Open chore claimed/);
  assert.match(result, /sensor.fixture_missing Not found/);
  assert.doesNotMatch(result, /Expired fixture|Closed chore/);
});

test('late calendar replies cannot replace a newer configuration', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-18T16:00:00Z'));
  let resolveFirst;
  const recap = new Recap();
  recap.setConfig({ calendars: [fixtureCalendar] });
  recap.hass = fixtureHass(async (_method, path) => path.includes(secondCalendar)
    ? [{ start: { date: '2026-12-18' }, summary: 'New fixture' }]
    : new Promise(resolve => { resolveFirst = resolve; }));
  recap.setConfig({ calendars: [secondCalendar] });
  resolveFirst([{ start: { date: '2026-12-18' }, summary: 'Stale fixture' }]);
  await settle();
  assert.match(textOf(recap._card), /New fixture/);
  assert.doesNotMatch(textOf(recap._card), /Stale fixture/);
});

test('recap updates when the optional skip list changes', () => {
  const recap = new Recap();
  const skipId = 'sensor.fixture_skips';
  const chore = { state: 'due', attributes: { friendly_name: 'Fixture chore' } };
  recap.setConfig({ chore_entities: [fixtureId], chore_exclusion_entity: skipId });
  recap.hass = fixtureHass(null, {
    [fixtureId]: chore, [skipId]: { attributes: { excluded_chores: [fixtureId] } },
  });
  assert.match(textOf(recap._card), /No open chores/);
  recap.hass = fixtureHass(null, {
    [fixtureId]: chore, [skipId]: { attributes: { excluded_chores: [] } },
  });
  assert.match(textOf(recap._card), /Fixture chore due/);
});
