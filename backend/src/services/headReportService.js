const {randomBytes}=require('node:crypto');
const workspace=require('./headWorkspaceService');
const model=require('../models/headWorkspaceModel');
const snapshots=new Map();
const TTL=15*60*1000;
const TITLES={output:'Research Output Report',accreditation:'Accreditation Summary Report',workload:'Adviser Workload Report',review:'Manuscript Review Report',usage:'Repository Usage Report',
 all:'Department Research Report',status:'Manuscript Status Summary',approved:'Approved Research Summary',program:'Program Research Output'};
function prune(){for(const [id,entry] of snapshots)if(entry.expires<=Date.now())snapshots.delete(id);}
function periodLabel(options){return options.from||options.to ? `${options.from||'Beginning'} to ${options.to||'Present'}` : 'All recorded dates';}
function failure(message,statusCode){const error=new Error(message);error.statusCode=statusCode;throw error;}
function matching(options){const {reportId,page,pageSize,...filters}=options;return JSON.stringify(filters);}
async function generated(headId,options){
  prune();
  if(options.reportId){
    const entry=snapshots.get(options.reportId);
    if(!entry||entry.headId!==headId)failure('Generated report is unavailable or has expired. Generate it again.',410);
    await workspace.snapshot(headId,async(head,connection)=>{
      if(head.department_id!==entry.report.department.id)failure('Generated report is no longer accessible.',403);
      // Revalidate current manuscript membership as well as the Head assignment before exporting cached data.
      const scope=model.where(head.department_id,entry.report.appliedFilters);
      const [rows]=await connection.execute(`SELECT m.id FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE ${scope.sql}`,scope.values);
      const current=new Set(rows.map(row=>row.id));
      if(entry.report.manuscripts.some(row=>!current.has(row.id)))failure('Report scope has changed. Generate it again.',409);
    });
    if(matching(options)!==entry.filterKey)failure('Report filters have changed. Generate it again.',409);
    return entry.report;
  }
  const report=await workspace.report(headId,options);
  const reportId=randomBytes(16).toString('hex');
  const result={...report,reportId,reportType:options.type,reportTitle:TITLES[options.type],periodLabel:periodLabel(options)};
  // Bound the cache; each user retains their three most recent reports.
  const own=[...snapshots].filter(([,entry])=>entry.headId===headId);
  while(own.length>=3)snapshots.delete(own.shift()[0]);
  while(snapshots.size>=50)snapshots.delete(snapshots.keys().next().value);
  snapshots.set(reportId,{headId,report:result,filterKey:matching(options),expires:Date.now()+TTL});
  return result;
}
function detailRows(report){
  if(report.reportType==='workload')return report.adviserWorkload;
  if(report.reportType==='usage')return report.manuscripts.filter(row=>row.views||row.downloads).sort((a,b)=>(b.views+b.downloads)-(a.views+a.downloads)||a.id-b.id);
  if(report.reportType==='approved')return report.manuscripts.filter(row=>['approved','archived'].includes(row.status));
  return report.manuscripts;
}
async function preview(headId,options){
  const report=await generated(headId,options),rows=detailRows(report);
  const total=rows.length,totalPages=Math.ceil(total/options.pageSize),page=Math.min(options.page,Math.max(1,totalPages));
  const {manuscripts,...metadata}=report;
  const items=rows.slice((page-1)*options.pageSize,page*options.pageSize);
  const presentation=require('./headReportPresentation');
  return {...metadata,items,metrics:presentation.metrics(report),detailTable:presentation.details(report,items),secondaryTables:presentation.secondary(report),pagination:{page,pageSize:options.pageSize,total,totalPages}};
}
module.exports={generated,preview,detailRows,TITLES};
