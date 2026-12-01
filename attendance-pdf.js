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
  canvas.width = canvas.height = 320;
  canvas.getContext('2d').drawImage(logo, 0, 0, 320, 320);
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

const navy='#163b60';
const metricCard=(label,value,ink,fill)=>({table:{widths:['*'],body:[[{stack:[{text:String(value),fontSize:22,bold:true,color:ink},{text:label,fontSize:9,color:ink}],fillColor:fill,margin:[4,7,4,7]}]]},layout:'noBorders'});
const statusCell=(mark,size=9)=>({text:mark==='–'?'–':mark,fontSize:size,bold:mark==='P'||mark==='O'||mark==='A',color:mark==='P'?'#166534':mark==='O'?'#92400e':mark==='A'?'#991b1b':'#64748b',fillColor:mark==='P'?'#e8f5eb':mark==='O'?'#fff1cf':mark==='A'?'#fde8e8':undefined});
const headCell=text=>({text,bold:true,color:'#ffffff',fillColor:navy});
const totalCell=text=>({text:String(text),bold:true,fillColor:'#e2edf4'});
function registerTables(rows,days){
 const pages=[];let group=[],height=0;
 for(const row of rows){const name=fitName(row.name,100,8);const rh=Math.max(29,name.height+10);if(group.length&&height+rh>385){pages.push(group);group=[];height=0}group.push({...row,nameCell:name.cell});height+=rh}
 if(group.length)pages.push(group);
 const dates=Array.from({length:days},(_,i)=>String(i+1).padStart(2,'0'));
 return pages.map((group,i)=>{const body=[['Guard name','Shift',...dates,'Duty','OT','Total'].map(headCell)];
 for(const row of group){body.push([{...row.nameCell,rowSpan:2,margin:[0,3,0,0]}, {text:'D',bold:true},...row.marks.map(x=>statusCell(x[0],7.5)),...row.counts.map(x=>({...totalCell(x),rowSpan:2,margin:[0,3,0,0]}))]);body.push([{}, {text:'N',bold:true},...row.marks.map(x=>statusCell(x[1],7.5)),{},{},{}])}
 body.push([totalCell('Page totals'),'',...dates.map(()=>''),...sums(group).map(totalCell)]);
 return {pageBreak:i?'before':undefined,stack:[{text:'GUARD ATTENDANCE  |  '+group.length+' records',alignment:'left',bold:true,fontSize:9,margin:[0,0,0,5]},{layout:{...layout,paddingTop:()=>1.5,paddingBottom:()=>1.5},table:{headerRows:1,dontBreakRows:true,widths:[100,14,...dates.map(()=>'*'),19,17,21],body}}]}});
}
function personalTable(row,month){
 const name=fitName(row.name,480,16);
 const labels=['Regular duty','Overtime','Total shifts','Total hours'];
 const values=[...row.counts,row.counts[2]*12];
 const body=[['Date','Day shift','Night shift','Duty','OT','Running total','Hours'].map(headCell)];
 let running=0;
 for(const [i,marks] of row.marks.entries()){
 const duty=Number(marks.includes('P')),ot=Number(marks.includes('O'));const worked=duty+ot;running+=worked;
 const d=new Date(month+'-'+String(i+1).padStart(2,'0')+'T12:00:00');
 body.push([{text:d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',weekday:'short'}),alignment:'left',margin:[5,0,0,0]},...marks.map(x=>({text:({P:'Present',O:'Overtime',A:'Absent'})[x]||'—',color:x==='A'?'#991b1b':x==='O'?'#854d0e':'#18364b',bold:x==='O'})),duty||'—',ot||'—',running,worked*12||'—']);
 }
 body.push([totalCell('MONTHLY TOTAL'),'','',totalCell(values[0]),totalCell(values[1]),totalCell(values[2]),totalCell(values[3])]);
 return [{text:'Employee name',alignment:'left',fontSize:8,color:'#64748b'}, {...name.cell,bold:true,fontSize:16,margin:[0,2,0,7]},
 {table:{widths:['*','*','*','*'],body:[labels.map(x=>({text:x,fontSize:9,bold:true,fillColor:'#e2edf4'})),values.map(x=>({text:String(x),fontSize:18,bold:true,margin:[0,3,0,3]}))]},layout},
 {text:'DAILY ATTENDANCE STATEMENT',alignment:'left',bold:true,fontSize:10,margin:[0,10,0,5]},
 {layout:{...layout,paddingTop:()=>1.5,paddingBottom:()=>1.5},table:{headerRows:1,dontBreakRows:true,widths:['*',65,65,30,30,60,42],body}},
 {text:'Total shifts = regular duty + overtime. Each shift = 12 hours. Running total is cumulative shifts. — indicates no entry or zero.',alignment:'left',fontSize:8,color:'#475569',margin:[0,7,0,0]}];
}
export async function downloadAttendance({month, location, rows, days, personal, sample}, stillCurrent) {
  ready ||= prepare().catch(error => {ready = undefined; throw error;});
  const logo = await ready;
  const total = sums(rows);
  const title = personal ? 'Personal attendance report' : 'Monthly attendance register';
  const period=new Date(month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
  const definition = {
    info:{title:title+' · '+month,author:'MJ Security Services'},
    pageSize:'A4',pageOrientation:personal?'portrait':'landscape',pageMargins:[26,82,26,34],
    defaultStyle:{font:'Roboto',fontSize:personal?8.5:7.5,color:'#18364b',alignment:'center'},
    images:{logo},header:() => ({margin:[26,14,26,0],stack:[{columns:[{image:'logo',width:44},{
      margin:[9,0,0,0],alignment:'left',stack:[{text:'MJ Security Services',bold:true,fontSize:17},
        {text:title+' | '+period+(sample?' | SAMPLE':''),fontSize:11},
        {text:location+'   |   Duty '+total[0]+'   OT '+total[1]+'   Total shifts '+total[2],fontSize:8},
        {text:'Day / Night   ·   P  Present     O  Overtime     A  Absent     –  Unmarked',fontSize:8}]}]},{canvas:[{type:'line',x1:0,y1:0,x2:personal?543:789,y2:0,lineWidth:1.5,lineColor:navy}],margin:[0,7,0,0]}]}),
    footer:(page,count) => ({columns:[{text:'MJ Security Services | '+period,alignment:'left'},{text:'Page '+page+' of '+count,alignment:'right'}],margin:[24,7,24,0],fontSize:8,color:'#64748b'}),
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
