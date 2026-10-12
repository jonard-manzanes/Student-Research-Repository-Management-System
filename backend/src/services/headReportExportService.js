const PDFDocument=require('pdfkit');
const ExcelJS=require('exceljs');
const presentation=require('./headReportPresentation');
const reports=require('./headReportService');
function sections(report){return [...presentation.secondary(report),presentation.details(report,reports.detailRows(report))];}
function display(value){return value===null ? 'Not recorded' : typeof value==='number' ? String(Math.round(value*100)/100) : String(value);}
function wrap(doc,value,width){
  const text=display(value),lines=[];let line='';
  for(const word of text.split(/\s+/)){
    if(doc.widthOfString((line?line+' ':'')+word)<=width){line+=(line?' ':'')+word;continue;}
    if(line){lines.push(line);line='';}
    for(const character of word){if(doc.widthOfString(line+character)>width){lines.push(line);line='';}line+=character;}
  }
  lines.push(line);return lines;
}
async function pdf(report){
  return new Promise((resolve,reject)=>{
    const doc=new PDFDocument({margin:36,size:'A4',layout:'landscape',bufferPages:true,info:{Title:report.reportTitle},compress:false});
    const chunks=[];doc.on('data',chunk=>chunks.push(chunk));doc.on('error',reject);doc.on('end',()=>resolve(Buffer.concat(chunks)));
    const left=36,width=doc.page.width-72,bottom=doc.page.height-48,lineHeight=10;
    let y;
    function header(){
      doc.font('Helvetica-Bold').fontSize(15).fillColor('#900303').text('Eastern Visayas State University',left,28,{width});
      doc.font('Helvetica').fontSize(9).fillColor('#29262e').text('Ormoc Campus | '+report.department.name,left,doc.y+4,{width});
      doc.font('Helvetica-Bold').fontSize(12).text(report.reportTitle,left,doc.y+6,{width});
      doc.font('Helvetica').fontSize(8).text('Reporting period: '+report.periodLabel+' | Generated: '+new Date(report.generatedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'}),left,doc.y+4,{width});
      doc.text('Program: '+(report.filters.programs.find(row=>row.id===report.appliedFilters.programId)?.name||'All department programs')+' | Academic year: '+(report.appliedFilters.academicYear||'All recorded years'),left,doc.y+4,{width});
      y=doc.y+10;
    }
    function page(){doc.addPage();header();}
    header();
    doc.font('Helvetica').fontSize(9).text(presentation.metrics(report).map(metric=>metric.label+': '+metric.value).join('    |    '),left,y,{width});y=doc.y+14;
    for(const section of sections(report)){
      const total=section.columns.reduce((n,col)=>n+col.width,0);
      const widths=section.columns.map(col=>width*col.width/total);
      function tableHeader(){
        if(y>bottom-60)page();
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#900303').text(section.title,left,y,{width});y=doc.y+6;
        doc.fontSize(8);const labels=section.columns.map((col,i)=>wrap(doc,col.label,widths[i]-10));
        const height=Math.max(...labels.map(lines=>lines.length))*lineHeight+10;
        doc.rect(left,y,width,height).fill('#f2eeee');doc.fillColor('#29262e');
        let x=left;for(let i=0;i<labels.length;i++){for(let j=0;j<labels[i].length;j++)doc.text(labels[i][j],x+5,y+5+j*lineHeight,{width:widths[i]-10,lineBreak:false});x+=widths[i];}
        y+=height;doc.font('Helvetica').fontSize(8);
      }
      if(section.rows.length){
        doc.font('Helvetica').fontSize(8);
        const firstHeight=Math.max(...section.rows[0].cells.map((cell,i)=>wrap(doc,cell,widths[i]-10).length))*lineHeight+10;
        if(y+42+Math.min(firstHeight,150)>bottom)page();
      }
      tableHeader();
      if(!section.rows.length){doc.text('No matching records.',left,y+6,{width});y=doc.y+12;continue;}
      for(const row of section.rows){
        doc.font('Helvetica').fontSize(8);
        const lines=row.cells.map((cell,i)=>wrap(doc,cell,widths[i]-10)),count=Math.max(...lines.map(cell=>cell.length));
        let offset=0;
        if(count*lineHeight+10>bottom-y&&count*lineHeight+10<bottom-150){page();tableHeader();}
        while(offset<count){
          const capacity=Math.floor((bottom-y-10)/lineHeight);
          if(capacity<1){page();tableHeader();continue;}
          const length=Math.min(count-offset,capacity);let x=left;
          for(let i=0;i<lines.length;i++){for(let j=0;j<length;j++)if(lines[i][offset+j]!==undefined)doc.text(lines[i][offset+j],x+5,y+5+j*lineHeight,{width:widths[i]-10,lineBreak:false});x+=widths[i];}
          y+=length*lineHeight+10;doc.moveTo(left,y).lineTo(left+width,y).strokeColor('#dddddd').stroke();offset+=length;
          if(offset<count){page();tableHeader();}
        }
      }
      y+=14;
    }
    if(report.reportType==='usage'){
      if(y>bottom-35)page();
      doc.fontSize(8).fillColor('#68616e').text('Recorded access only. Downloads measure completed PDF transfers, including preview retrieval. Historical usage before tracking is unavailable.',left,y,{width});
    }
    const range=doc.bufferedPageRange();
    for(let i=0;i<range.count;i++){
      doc.switchToPage(i);doc.font('Helvetica').fontSize(7).fillColor('#68616e');
      const margin=doc.page.margins.bottom;doc.page.margins.bottom=0;
      doc.text(`Department research evidence | Page ${i+1} of ${range.count}`,left,doc.page.height-28,{width,align:'right',lineBreak:false});
      doc.page.margins.bottom=margin;
    }
    doc.end();
  });
}
function style(sheet){
  sheet.views=[{state:'frozen',ySplit:1}];sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
  sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF900303'}};
  sheet.eachRow(row=>{row.alignment={vertical:'top',wrapText:true};});
}
async function xlsx(report){
  const book=new ExcelJS.Workbook();book.creator='Eastern Visayas State University';book.created=new Date(report.generatedAt);
  const scope=book.addWorksheet('Report scope');scope.columns=[{header:'Field',key:'field',width:26},{header:'Value',key:'value',width:80}];
  scope.addRows([
    {field:'Department',value:report.department.name},{field:'Institution',value:'Eastern Visayas State University'},
    {field:'Campus',value:'Ormoc Campus'},{field:'Report',value:report.reportTitle},{field:'Reporting period',value:report.periodLabel},
    {field:'Generated at',value:new Date(report.generatedAt)},{field:'Program',value:report.filters.programs.find(row=>row.id===report.appliedFilters.programId)?.name||'All department programs'},
    {field:'Academic year',value:report.appliedFilters.academicYear||'All recorded years'},{field:'Start date',value:report.appliedFilters.from?new Date(report.appliedFilters.from+'T00:00:00Z'):null},
    {field:'End date',value:report.appliedFilters.to?new Date(report.appliedFilters.to+'T00:00:00Z'):null},
    {field:'Scope',value:'Original submission cohort; usage also filters access dates. Research evidence, not an accreditation compliance certification.'},
  ]);style(scope);scope.getCell('B7').numFmt='yyyy-mm-dd hh:mm';scope.getCell('B10').numFmt='yyyy-mm-dd';scope.getCell('B11').numFmt='yyyy-mm-dd';
  const summary=book.addWorksheet('Summary');summary.columns=[{header:'Metric',key:'label',width:35},{header:'Value',key:'value',width:20}];summary.addRows(presentation.metrics(report));style(summary);
  for(const section of sections(report)){
    const sheet=book.addWorksheet(section.title.slice(0,31));
    sheet.columns=section.columns.map((col,index)=>({header:col.label,key:String(index),width:Math.max(14,Math.min(65,col.width*22))}));
    for(const record of section.rows)sheet.addRow(record.cells.map((cell,i)=>section.columns[i].format==='date'&&cell ? new Date(cell+'T00:00:00Z') : cell));
    section.columns.forEach((col,index)=>{if(col.format==='date')sheet.getColumn(index+1).numFmt='yyyy-mm-dd';if(col.format==='number')sheet.getColumn(index+1).numFmt='0.##';});
    style(sheet);sheet.autoFilter={from:'A1',to:{row:Math.max(1,sheet.rowCount),column:section.columns.length}};
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
module.exports={pdf,xlsx,sections};
