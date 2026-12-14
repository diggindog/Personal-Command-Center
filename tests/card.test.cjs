const {test} = require('node:test');
const assert = require('node:assert/strict');
class FakeElement {
  constructor(){this.children=[];this.style={setProperty(){}};}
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
test('registered and empty stub',()=>{assert.equal(window.customCards.length,1);assert.deepEqual(Card.getStubConfig().entities,[]);assert.ok(Card.getConfigForm().schema.length);});
test('validation',()=>{const c=new Card();assert.throws(()=>c.setConfig({mode:'bad'}));assert.throws(()=>c.setConfig({entities:'bad'}));assert.throws(()=>c.setConfig({healthy_above:40,warning_above:60}));});
test('attention hides zero, shows positive and unavailable',()=>{const c=new Card();c.setConfig({mode:'attention',entities:[fixtureId]});c.hass=state(0);assert.match(c._card.children[1].textContent,/No active/);c.hass=state(2);assert.equal(c._card.children[1].children.length,1);c.hass=state('unavailable');assert.equal(c._card.children[1].children.length,1);});
test('health bar and missing entity',()=>{const c=new Card();c.setConfig({mode:'health',entities:[fixtureId]});c.hass=state(95);assert.equal(c._card.children[1].children[0].children[2].children[0].style.width,'95%');c.hass={states:{}};assert.equal(c._card.children[1].children[0].children[1].textContent,'Not found');});
