import assert from 'node:assert/strict';
import {stateLabel,markLabel,MARKS,changedMark,normalizedState,markState} from '../duty-requests.mjs';
assert.equal(MARKS.length,6);
assert.equal(stateLabel({day_status:'P',night_status:'P',ot_shift:'day'}),'Night Duty + Day OT');
assert.equal(stateLabel({day_status:'P',night_status:'P',ot_shift:'night'}),'Day Duty + Night OT');
assert.equal(stateLabel({day_status:'P'}),'Day Duty');
assert.equal(stateLabel({night_status:'P'}),'Night Duty');
assert.equal(stateLabel({day_status:'A',night_status:'A'}),'Absent');
assert.equal(stateLabel({}),'Not marked');
assert.equal(stateLabel({day_status:'A'}),'Day absent · Night not marked');
assert.equal(markLabel('clear'),'Not marked');
console.log('Duty request labels passed');

assert.equal(changedMark({day_status:'P'},'day'),false);
assert.equal(changedMark({day_status:'P',night_status:'A'},'day'),true);
assert.equal(changedMark({},'clear'),false);
assert.equal(changedMark({day_status:'P',night_status:'P',ot_shift:'day'},'day_ot'),true);
assert.deepEqual(normalizedState({ot_shift:'day'}),{day_status:null,night_status:null,ot_shift:'night'});
assert.deepEqual(markState('night_ot'),{day_status:'P',night_status:'P',ot_shift:'day'});
