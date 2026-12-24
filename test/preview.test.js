const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameState, buildClientView, handleAction, getEffectiveCost, findBestPayment } = require('../server/engine');
const { buildLevel1Deck, buildLevel2Deck, buildLevel3Deck } = require('../server/cards');
const first = buildLevel1Deck();
const second = buildLevel2Deck();
const third = buildLevel3Deck();

function sample() {
  const g = createGameState([{id:'a',name:'甲'}, {id:'b',name:'乙'}]);
  g.energyRow = ['red','blue','yellow','red','black','blue'];
  g.display = {1:first.slice(0,4), 2:second.slice(0,3), 3:third.slice(0,2)};
  return g;
}

test('拿球预览按实付计算，含存档、折扣、改色、倍增，不改变局面', () => {
  const g=sample(), player=g.players[0];
  player.gizmos.push(third.find(c=>c.effect.discountLevel2),third.find(c=>c.effect.discountFromFile),
    first.find(c=>c.type==='converter'),second.find(c=>c.effect.kind==='double'),
    first.find(c=>c.type==='pick' && c.effect.triggerColors.includes('red')));
  player.filed=[second.find(c=>c.cost===3 && c.color==='blue')];
  const before=structuredClone(g);
  const view=buildClientView(g,player.id);
  assert.deepEqual(g,before);
  assert.deepEqual(buildClientView(g,g.players[1].id).pickPreview,{});
  assert.equal(view.pickPreview.red.triggers.length,1);
  assert.ok(view.pickPreview.blue.unlock.includes(player.filed[0].id));
  for(const [color,projection] of Object.entries(view.pickPreview)){
    const sim=structuredClone(g);
    assert.ok(handleAction(sim,player.id,{type:'PICK',index:g.energyRow.indexOf(color)}).ok);
    const actual=sim.players[0];
    const expected=[];
    for(const card of [...Object.values(g.display).flat(),...player.filed]){
      const src=player.filed.includes(card)?'file':'display';
      const cost=getEffectiveCost(player,card,src);
      const pay=findBestPayment(actual.energy,actual.gizmos,card.color,cost);
      if(!view.affordability[src+':'+card.id].canPay && pay.canPay) expected.push(card.id);
    }
    assert.deepEqual(projection.unlock,expected);
  }
});

test('能量环已满或处于研发选择阶段时，不提示拿球', () => {
  const g=sample(),player=g.players[0];
  player.energy.blue=5;
  assert.deepEqual(buildClientView(g,player.id).pickPreview,{});
  player.energy.blue=0;
  assert.ok(handleAction(g,player.id,{type:'RESEARCH',level:1}).ok);
  assert.deepEqual(buildClientView(g,player.id).pickPreview,{});
});
