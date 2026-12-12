import assert from 'node:assert/strict';
import {matchingGuards,dutyDetails,fitPercent,isNewerBuild,canKeepPublicSnapshot} from '../viewer-experience.mjs';
const roster=[{"id":1,"name":"Abhishek Kumar","employee_code":"MJ123"},{"id":2,"name":"Abhishek Kumari","employee_code":"MJ124"},{"id":3,"name":"Ramesh Singh","employee_code":"MJ125"}];
assert.deepEqual(matchingGuards(roster,'abhishek kumra').map(g=>g.id),[1]);
assert.equal(matchingGuards(roster,'kumar abhishek').length,2);
assert.equal(matchingGuards(roster,'MJ125')[0].id,3);
assert.equal(matchingGuards(roster,'ramseh',false).length,0);
assert.equal(matchingGuards(roster,'zzzz').length,0);
assert.equal(dutyDetails({day_status:'P',night_status:'P',ot_shift:'day'}).label,'Night duty + Day OT');
assert.equal(dutyDetails({day_status:'P',night_status:'P'}).hours,24);
assert.equal(dutyDetails({day_status:'A'}).label,'Partial record · check both shifts');
assert.equal(dutyDetails({day_status:'P'},false).hours,0);
assert.equal(fitPercent(1000,500,100),50);
assert.equal(fitPercent(2000,300,100),40);
assert.equal(isNewerBuild('20261206-53','20261202-52'),true);
assert.equal(isNewerBuild('20261202-52','20261206-53'),false);
assert.equal(isNewerBuild('20261206-53','20261206-53'),false);
const scope={role:'',viewerToken:null,demoMode:false,loadedKey:'a|2026-12',site:'a',month:'2026-12',offline:true};
assert.equal(canKeepPublicSnapshot(scope),true);
for(const changes of [{role:'admin'},{viewerToken:'secret'},{demoMode:true},{site:'b'},{month:'2026-11'},{offline:false}])assert.equal(canKeepPublicSnapshot({...scope,...changes}),false);
console.log('Viewer experience assertions passed');

// Final stability checks are part of the existing viewer CI job.
await import('../salary-profile.test.mjs');
await import('../profile-salary-open.test.mjs');
await import('./multiselect-highlight.mjs');
await import('./final-polish.mjs');

await import('./update-cache.mjs');

await import('./operation-feedback.mjs');

await import('./duty-requests.mjs');

await import('./final-cleanup.mjs');
