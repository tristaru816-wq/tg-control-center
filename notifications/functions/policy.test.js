const {test}=require('node:test');const assert=require('node:assert/strict');const {issues,transitions}=require('./policy');
const source={desktopStatus:{online:true,lastSeen:1000,accounts:{}},dashboard:{accounts:[{id:'a',name:'AUT'}]}};
test('fresh heartbeat, exact expiry, no worker before first heartbeat',()=>{assert.deepEqual(issues(source,1120),{});assert.ok(issues(source,1121).worker);assert.deepEqual(issues({},300),{});});
test('notify once and recover once',()=>{const a=issues(source,1200);assert.equal(transitions({},a).length,1);assert.equal(transitions(a,a).length,0);assert.equal(transitions(a,{}).length,1);assert.equal(transitions({},{}).length,0);});
test('blocked account independent from worker status, no secret details',()=>{const s=structuredClone(source);s.desktopStatus.accounts.a={blocked:true,detail:'secret phone'};const a=issues(s,1001);assert.equal(Object.keys(a).length,1);assert.ok(!JSON.stringify(a).includes('secret'));assert.ok(a['account:a'].body.includes('AUT'));});
test('manual stop alerts even if lastSeen recent',()=>{const s=structuredClone(source);s.desktopStatus.online=false;assert.ok(issues(s,1001).worker);});
test('healthy, paused and removed accounts do not become errors',()=>{assert.deepEqual(issues(source,1001),{});const s=structuredClone(source);s.desktopStatus.accounts.deleted={blocked:true};assert.deepEqual(issues(s,1001),{});});
