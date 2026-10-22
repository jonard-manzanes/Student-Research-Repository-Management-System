const labels={submitted:'Pending Adviser Review',under_adviser_review:'Pending Adviser Review',revision_required:'Adviser Revision Required',adviser_approved:'Pending Department Head Review',
 under_department_head_review:'Pending Department Head Review',department_head_revision_required:'Department Head Revision Required',approved:'Approved',archived:'Archived',rejected:'Rejected'};
const date=value=>value ? typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : new Date(value).toISOString().slice(0,10) : null;
const col=(key,label,width=1,format='text')=>({key,label,width,format});
const manuscripts=[col('title','Manuscript title',2.5),col('authors','Authors',1.7),col('adviser','Adviser',1.2),col('program','Program',1.2),col('submitted_at','Submission date',1,'date'),col('status','Current status',1.3)];
function table(title,columns,records){return {title,columns,rows:records.map((row,index)=>({id:row.id??index,cells:columns.map(column=>{
 const value=row[column.key];
 if(column.key==='authors')return value.join('; ');
 if(column.key==='status')return labels[value]||value;
 if(column.format==='date')return date(value);
 return value??null;
})}))};}
function details(report,records){
 const type=report.reportType;
 if(type==='workload')return table('Adviser workload',[col('name','Adviser name',2),col('totalManuscripts','Assigned manuscripts',1,'number'),col('pendingReviews','Pending reviews',1,'number'),col('completedReviews','Completed reviews',1,'number'),col('revisionRequests','Revision requests',1,'number'),col('averageReviewHours','Average turnaround (hours)',1.5,'number')],records);
 if(type==='review')return table('Manuscript reviews',[...manuscripts.slice(0,5),col('reviewStage','Review stage',1.4),manuscripts[5],col('revisionRequests','Revision requests',0.8,'number'),col('latestDecision','Latest decision',1),col('finalApprovalDate','Final approval date',1,'date')],records);
 if(type==='usage')return table('Repository access',[manuscripts[0],manuscripts[1],manuscripts[3],col('views','Views',0.7,'number'),col('downloads','Downloads',0.8,'number')],records);
 return table('Supporting manuscripts',[...manuscripts,col('research_year','Research year',1),col('research_domain','Research domain',1.2)],records);
}
function grouped(title,rows){return table(title,[col('label','Category',4),col('count','Manuscripts',1,'number')],rows);}
function secondary(report){
 const types=['output','accreditation','all'];
 if(types.includes(report.reportType)) {
   const years=new Map();for(const row of report.manuscripts)years.set(row.research_year||'Not recorded',(years.get(row.research_year||'Not recorded')||0)+1);
   return [grouped('Research output by program',report.byProgram),grouped('Research output by submission year',report.byYear),
    grouped('Research output by research year',[...years].sort(([a],[b])=>String(a).localeCompare(String(b))).map(([label,count])=>({label,count}))),grouped('Research domain distribution',report.byDomain),
    ...(report.reportType==='all'?[grouped('Manuscript status summary',report.byStatus.map(row=>({...row,label:labels[row.label]||row.label}))),grouped('Approved and archived research',report.approvedByProgram)]:[])];
 }
 if(report.reportType==='usage')return [table('Most accessed manuscripts',[col('label','Manuscript title',4),col('count','Views and downloads',1,'number')],
  report.manuscripts.filter(row=>row.views||row.downloads).sort((a,b)=>(b.views+b.downloads)-(a.views+a.downloads)||a.id-b.id).slice(0,5).map(row=>({id:row.id,label:row.title,count:row.views+row.downloads})))];
 if(report.reportType==='status')return [grouped('Manuscript status summary',report.byStatus.map(row=>({...row,label:labels[row.label]||row.label})))];
 if(report.reportType==='approved')return [grouped('Approved and archived research',report.approvedByProgram)];
 if(report.reportType==='program')return [grouped('Program-level research output',report.byProgram)];
 return [];
}
function metrics(report){
 if(report.reportType==='usage')return [{label:'Total views',value:report.usage.views},{label:'Total downloads',value:report.usage.downloads},{label:'Total repository usage',value:report.usage.views+report.usage.downloads}];
 if(report.reportType==='workload')return [{label:'Advisers',value:report.adviserWorkload.length},{label:'Assigned manuscripts',value:report.adviserWorkload.reduce((n,row)=>n+row.totalManuscripts,0)},{label:'Pending reviews',value:report.adviserWorkload.reduce((n,row)=>n+row.pendingReviews,0)}];
 if(report.reportType==='review')return [{label:'Total manuscripts',value:report.summary.totalManuscripts},{label:'Revision requests',value:report.manuscripts.reduce((n,row)=>n+row.revisionRequests,0)}];
 return [{label:'Total manuscripts',value:report.summary.totalManuscripts},{label:'Approved manuscripts',value:report.summary.approvedManuscripts+report.summary.archivedManuscripts}];
}
module.exports={details,secondary,metrics};
