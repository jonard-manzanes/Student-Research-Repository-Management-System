const PDFDocument=require("pdfkit");
const ExcelJS=require("exceljs");
function sections(report,type){
  const all=[
    {key:"output",title:"Research output summary",rows:Object.entries(report.summary).map(([label,count])=>({label,count}))},
    {key:"status",title:"Manuscript status summary",rows:report.byStatus},
    {key:"approved",title:"Approved and archived research",rows:report.approvedByProgram},
    {key:"program",title:"Program-level research output",rows:report.byProgram},
    {key:"accreditation",title:"Accreditation research evidence",rows:report.byYear},
  ];
  return type==="all"?all:all.filter(section=>section.key===type);
}
async function pdf(report,type){
  return new Promise((resolve,reject)=>{
    const doc=new PDFDocument({margin:44,size:"A4",info:{Title:"Department research report"},compress:false});
    const chunks=[];
    doc.on("data",chunk=>chunks.push(chunk));doc.on("error",reject);doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.fontSize(18).fillColor("#900303").text("Department research report");
    doc.fontSize(11).fillColor("#29262e").text(report.department.name);
    doc.fontSize(9).text("Generated: "+report.generatedAt);
    const filters=report.appliedFilters;
    doc.text("Filters: "+["Academic year: "+(filters.academicYear||"All"),"Program: "+(report.filters.programs.find(p=>p.id===filters.programId)?.name||"All"),
      "Status: "+(filters.status||"all"),"Dates: "+(filters.from||"Any")+" to "+(filters.to||"Any")].join(" | "));
    for(const section of sections(report,type)){
      if(doc.y>doc.page.height-120)doc.addPage();
      doc.moveDown().fontSize(12).fillColor("#900303").text(section.title);
      doc.fontSize(10).fillColor("#29262e");
      if(!section.rows.length)doc.text("No matching records.");
      for(const row of section.rows)doc.text(String(row.label).replaceAll("_"," ")+" — "+row.count);
    }
    doc.moveDown().fontSize(8).fillColor("#68616e").text("Department-only report. Counts include submitted departmental manuscripts; student drafts are excluded. Accreditation evidence is a research summary, not a certification of compliance.");
    doc.end();
  });
}
async function xlsx(report,type){
  const book=new ExcelJS.Workbook();
  book.creator="Research Repository";book.created=new Date(report.generatedAt);
  const context=book.addWorksheet("Report scope");
  context.columns=[{header:"Field",key:"field",width:30},{header:"Value",key:"value",width:70}];
  context.addRows([
    {field:"Department",value:report.department.name},{field:"Generated at",value:report.generatedAt},
    {field:"Academic year",value:report.appliedFilters.academicYear||"All"},
    {field:"Program",value:report.filters.programs.find(p=>p.id===report.appliedFilters.programId)?.name||"All"},
    {field:"Status",value:report.appliedFilters.status||"all"},{field:"Start date",value:report.appliedFilters.from||"Any"},{field:"End date",value:report.appliedFilters.to||"Any"},
    {field:"Access",value:"Private department-only"},{field:"Evidence scope",value:"Research summary only; not accreditation compliance certification"},
  ]);
  for(const section of sections(report,type)){
    const sheet=book.addWorksheet(section.title.slice(0,31));
    sheet.columns=[{header:"Category",key:"label",width:55},{header:"Manuscripts",key:"count",width:18}];
    sheet.addRows(section.rows);
    sheet.views=[{state:"frozen",ySplit:1}];
    sheet.getRow(1).font={bold:true,color:{argb:"FFFFFFFF"}};
    sheet.getRow(1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF900303"}};
    sheet.autoFilter={from:"A1",to:"B"+Math.max(1,sheet.rowCount)};
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
module.exports={pdf,xlsx,sections};
