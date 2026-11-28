// Lazy, integrity-checked browser distribution. Attendance stays on the device.
const distribution = 'https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/build/';
const assets = [
  ['pdfmake.min.js', 'lJjkNYQHjhYWjPQ1J+VRmUWLHQmI3rSWm4a1O5DgTZE9pnOWGEIZrB1+6CPiCBO4'],
  ['vfs_fonts.js', '9S7Ilxk6Bury0z1E97Cu5/6L5cbtrw+G107/510IFVp+yr3HL03mhYwvDqMVryit']
];
let ready;
async function prepare() {
  for (const [file, digest] of assets) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      script.integrity = 'sha384-' + digest;
      script.src = distribution + file;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(Error('PDF components could not load')); };
      document.head.append(script);
    });
  }
  const logo = new Image();
  logo.src = new URL('./mj-security-logo.webp', import.meta.url);
  await logo.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  canvas.getContext('2d').drawImage(logo, 0, 0, 160, 160);
  return canvas.toDataURL('image/png');
}
const layout = {
  hLineColor: () => '#bbc9d4', vLineColor: () => '#bbc9d4',
  hLineWidth: () => 0.35, vLineWidth: () => 0.35,
  paddingLeft: () => 1, paddingRight: () => 1, paddingTop: () => 2, paddingBottom: () => 2,
  fillColor: i => i === 0 ? '#e2edf4' : (i % 2 ? null : '#f5f8fa')
};
const heading = text => ({text, bold: true});
const sums = rows => rows.reduce((total, row) => row.counts.map((n, i) => n + total[i]), [0, 0, 0]);

// Explicit line breaks keep long identifiers inside the name column. Browser
// shaping preserves names in scripts outside the bundled font's coverage.
function fitName(name, width, size) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = size + 'px sans-serif';
  const lines = [''];
  for (const {segment} of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(name)) {
    const last = lines.length - 1;
    if (lines[last] && ctx.measureText(lines[last] + segment).width > width - 5) lines.push(segment);
    else lines[last] += segment;
  }
  if (/^[\u0020-\u024f]*$/u.test(name)) return {cell: {text:lines.join('\n'), alignment:'left'}, height: lines.length * (size + 3)};
  canvas.width = width * 3;
  canvas.height = (size + 4) * lines.length * 3;
  ctx.scale(3,3);
  ctx.font = size + 'px sans-serif';
  ctx.fillStyle = '#18364b';
  lines.forEach((line,i) => ctx.fillText(line,0,(i+1)*(size+4)-2));
  return {cell:{image:canvas.toDataURL(),width,alignment:'left'},height:canvas.height / 3};
}

function registerTables(rows, days) {
  const pages = [];
  let group = [], height = 0;
  for (const row of rows) {
    const name = fitName(row.name, 106, 7);
    const rowHeight = Math.max(23, name.height + 6);
    if (group.length && height + rowHeight > 380) {pages.push(group); group = []; height = 0;}
    group.push({...row, nameCell:name.cell});
    height += rowHeight;
  }
  if (group.length) pages.push(group);
  const dates = Array.from({length:days},(_,i) => String(i+1));
  return pages.map((group,i) => {
    const header = ['Guard name',...dates,'Duty','OT','Total'].map(heading);
    const body = [header,...group.map(row => [row.nameCell,...row.marks.map(([day,night]) => day+'\n'+night),...row.counts])];
    body.push([{text:'Page totals',bold:true},...dates.map(() => ''),...sums(group)]);
    return {pageBreak:i?'before':undefined,layout,table:{headerRows:1,dontBreakRows:true,
      widths:[106,...dates.map(() => '*'),19,17,21],body}};
  });
}

function personalTable(row, month) {
  const name = fitName(row.name, 450, 12);
  name.cell.fontSize = 12;
  const body = [['Duty date','Day','Night','Duty','OT','Hours'].map(heading)];
  for (const [i, marks] of row.marks.entries()) {
    const worked = marks.filter(x => x === 'P' || x === 'O').length;
    body.push([month+'-'+String(i+1).padStart(2,'0'),...marks,Number(worked>0),Number(worked===2),worked*12]);
  }
  body.push([heading('Page totals'),'','',row.counts[0],row.counts[1],row.counts[2]*12]);
  return [name.cell,{margin:[0,5,0,0],layout,table:{headerRows:1,widths:['*',50,50,50,50,50],body}}];
}

export async function downloadAttendance({month, location, rows, days, personal, sample}, stillCurrent) {
  ready ||= prepare().catch(error => {ready = undefined; throw error;});
  const logo = await ready;
  const total = sums(rows);
  const title = personal ? 'Personal attendance' : 'Monthly attendance register';
  const definition = {
    info:{title:title+' · '+month,author:'MJ Security Services'},
    pageSize:'A4',pageOrientation:personal?'portrait':'landscape',pageMargins:[22,82,22,30],
    defaultStyle:{font:'Roboto',fontSize:personal?9:7,color:'#18364b',alignment:'center'},
    images:{logo},header:() => ({margin:[22,16,22,0],columns:[{image:'logo',width:35},{
      margin:[9,0,0,0],alignment:'left',stack:[{text:'MJ Security Services',bold:true,fontSize:14},
        {text:title+' · '+month+(sample?' · SAMPLE':''),fontSize:11},
        {text:location+'   |   Duty '+total[0]+'   OT '+total[1]+'   Total shifts '+total[2],fontSize:9},
        {text:'Day / Night   ·   P  Present     O  Overtime     A  Absent     –  Unmarked',fontSize:8}]}]}),
    footer:(page,count) => ({text:'Page '+page+' of '+count,alignment:'right',margin:[22,5,22,0],fontSize:8}),
    content:personal?personalTable(rows[0],month):registerTables(rows, days)
  };
  const blob = await window.pdfMake.createPdf(definition).getBlob();
  if (!stillCurrent()) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = (sample?'SAMPLE-':'MJ-')+(personal?'personal':'register')+'-'+month+'.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
