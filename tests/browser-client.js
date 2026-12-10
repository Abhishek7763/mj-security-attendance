// Synthetic Supabase transport for the local browser regression suite.
const sites = ['A', 'B'].map(id => ({id, name: 'Site ' + id, companies: {name: 'Training'}, day_target: 2, night_target: null}));
const guardList = site => Array.from({length: window.fixtureSize || 3}, (_, i) => ({
  employee_code: 'MJ-0000000'+i, id: site + i, name: site + ' Training ' + (i + 1) + (i === 1 ? ' Long Family Name'.repeat(5) : ''),
  rank: i===0?'Supervisor':'S/G', joined_on: '2020-01-01', left_on: null, location_id: site
}));
const rows = new Map();
const corrections = [];
const key = row => row.guard_id + '|' + row.duty_date;
const result = data => ({data, error: null});
let user = new URLSearchParams(location.search).has('qa-admin') ? {id:'training-account'} : null;
window.fixture = {reads: 0, delay: {}, allowed: sites, channels: [], writes: 0};
window.confirm = () => true;
window.open = url => { window.fixture.shared = url; };
function table(name) {
  const filters = {};
  const q = {
    select() { return q; }, order() { return q; },
    eq(k, v) { filters[k] = v; return q; }, gte() { return q; }, lte() { return q; },
    lt() {return q;}, insert(row) { corrections.push({...row,id:'request',status:'pending',guards:{name:'A Training 1'}});return result(null);},
    update(changes) {q.changes=changes;return q;},single() {return q;},
    range() { return q; }, maybeSingle() { return q; },
    upsert(batch) { for (const r of batch) rows.set(key(r), r); window.fixture.writes++; return result(null); },
    then(resolve) {
      window.fixture.reads++;
      const site = filters.location_id;
      if (q.changes && name === 'correction_requests') Object.assign(corrections.find(x=>x.id===filters.id),q.changes);
      const data = {locations: window.fixture.allowed, profiles: {active:true,role:'location_admin'},
        guards: guardList(site), attendance: [...rows.values()].filter(r => r.location_id === site && (!filters.duty_date || r.duty_date === filters.duty_date)),
        month_locks: null, correction_requests: corrections.filter(x => !filters.status || x.status === filters.status), audit_logs: []};
      resolve(result(data[name]));
    }
  };
  return q;
}
export function createClient() {
  return {from: table,
    rpc: async (name,{p_location,p_changes}) => {
      if(window.fixture.failWrite)return {error:{message:'Synthetic offline failure'}};
      if (name !== 'save_attendance_changes') throw Error('Unexpected RPC');
      for (const row of p_changes) {
        const old=rows.get(key(row)) || {};
        if (['day_status','night_status'].some(k => (old[k] ?? null) !== row.expected[k])) return {error:{code:'40001'}};
      }
      for (const row of p_changes) rows.set(key(row),{...row,location_id:p_location});
      window.fixture.writes++;
      return result(null);
    },
    auth: {onAuthStateChange(){},getUser: async () => result({user}), signOut: async () => {user = null;},
      signInWithPassword: async () => { user = {id:'training-account'}; return result({user}); }},
    functions: {invoke: async (name, {body,signal}) => {
      window.fixture.reads++;
      if(name==='guard-public-profile'){window.fixture.profileReads=(window.fixture.profileReads||0)+1;if(window.fixture.profileFail)return {error:{message:'Synthetic profile failure'}};return result(null)}
      if (body.action === 'public_list') return result({sites});
      await new Promise(r => {const cancel=()=>{clearTimeout(timer);window.fixture.aborts=(window.fixture.aborts||0)+1;r()};const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);r()},window.fixture.delay[body.month]||0);signal?.addEventListener('abort',cancel,{once:true})});
      if(signal?.aborted)return {error:{name:'FunctionsFetchError'}};
      if(window.fixture.failPublicOnce){window.fixture.failPublicOnce=false;return {error:{name:'FunctionsFetchError'}}}
      const guards = guardList(body.site);
      return result({site: sites.find(s => s.id === body.site), guards,
        attendance: [{guard_id: guards[0].id, duty_date:body.month + '-01', day_status:window.fixture.firstDay||'P', night_status:'P', ot_shift:'night'}]});
    }},
    channel(name) {
      const channel = {name, filters: [], on(_,filter,cb){channel.filters.push(filter);channel.notify=cb;return channel;},subscribe(){return channel;}};
      window.fixture.channels.push(channel); return channel;
    },
    async removeChannel(channel){window.fixture.channels = window.fixture.channels.filter(c => c !== channel);}
  };
}
