import assert from 'node:assert/strict';
import {calculateSalary,DEFAULT_RATES} from './salary-profile.mjs';
assert.equal(calculateSalary(26,4,DEFAULT_RATES,31,[{amount:200}]).net,13300);
assert.equal(calculateSalary(30,0,DEFAULT_RATES,30).net,13500);
assert.equal(calculateSalary(26,4,{...DEFAULT_RATES,food_mode:'daily',food_rate:100},28).net,13700);
assert.equal(calculateSalary(0,0,DEFAULT_RATES,31).net,-3000);
assert.equal(calculateSalary(1,1,DEFAULT_RATES,31,[{amount:-5}]).other,0);
console.log('Salary estimate tests passed');
