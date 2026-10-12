const workspace=require('./headWorkspaceValidation');
const {positiveInteger}=require('./studentManuscriptValidation');
const TYPES=['all','output','accreditation','workload','review','usage','status','approved','program'];
function invalid(message){const error=new Error(message);error.statusCode=400;throw error;}
function parse(query={}) {
  const type=query.type||'accreditation';
  if(typeof type!=='string'||!TYPES.includes(type))invalid('Invalid report type.');
  const period=query.period||'all';
  if(!['all','current_year','previous_year','custom'].includes(period))invalid('Invalid reporting period.');
  const reportId=query.reportId;
  if(reportId!==undefined&&(typeof reportId!=='string'||!/^[a-f0-9]{32}$/.test(reportId)))invalid('Invalid generated report identifier.');
  let options=workspace.filters(query);
  if(period==='current_year'||period==='previous_year') {
    if(options.from||options.to)invalid('Custom dates require the custom reporting period.');
    const year=Number(require('../utils/revisionDeadline').todayInManila().slice(0,4))-(period==='previous_year'?1:0);
    options={...options,from:year+'-01-01',to:year+'-12-31'};
  }
  if(period==='custom'&&(!options.from||!options.to))invalid('Select both start and end dates for a custom period.');
  return {...options,type,period,reportId,page:positiveInteger(query.page,'page',1,1000000),pageSize:positiveInteger(query.pageSize,'page size',25,50)};
}
module.exports={parse,TYPES};
