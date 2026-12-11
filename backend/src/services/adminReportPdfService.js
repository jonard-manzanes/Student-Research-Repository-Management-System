const PDFDocument = require('pdfkit');

// Shared report presentation feeds JSON preview, CSV and PDF; no queries during export.
function pdf(report) {
  return new Promise((resolve,reject) => {
    const doc = new PDFDocument({size:'A4',layout:'landscape',margin:32,bufferPages:true,info:{Title:report.reportTitle,Author:'Eastern Visayas State University'}});
    const chunks = []; doc.on('data',chunk => chunks.push(chunk)); doc.on('end',() => resolve(Buffer.concat(chunks))); doc.on('error',reject);
    const left = 32, width = doc.page.width-64, bottom = doc.page.height-42;
    let y = 0;
    function header() {
      doc.fillColor('#900303').font('Helvetica-Bold').fontSize(15).text('Eastern Visayas State University',left,26,{width});
      doc.fillColor('#333333').font('Helvetica').fontSize(9).text('Ormoc Campus | Administrator Analytics & Reports',left,doc.y+3,{width});
      doc.font('Helvetica-Bold').fontSize(12).text(report.reportTitle,left,doc.y+7,{width});
      doc.font('Helvetica').fontSize(8).text('Generated: '+new Date(report.generatedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' (Asia/Manila)',left,doc.y+4,{width});
      y = doc.y+12;
    }
    function page() { doc.addPage(); header(); }
    function paragraph(text, bold = false) {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      const height = doc.heightOfString(text,{width});
      if (y+height>bottom) page();
      doc.text(text,left,y,{width}); y=doc.y+6;
    }
    // Hard-wrap unbroken strings too, avoiding table-cell overflow.
    function lines(value, cellWidth) {
      const output = []; let line = '';
      for (const word of String(value ?? '').split(/\s+/)) {
        if (doc.widthOfString((line?line+' ':'')+word)<=cellWidth) { line+=(line?' ':'')+word; continue; }
        if (line) { output.push(line); line=''; }
        for (const character of word) {
          if (doc.widthOfString(line+character)>cellWidth) { output.push(line); line=''; }
          line+=character;
        }
      }
      output.push(line); return output;
    }
    header();
    for (const [key,value] of report.filters) paragraph(key+': '+value);
    paragraph('Summary statistics',true);
    paragraph(report.summary.map(s => s.label+': '+s.value).join('   |   '));
    for (const section of report.sections) {
      const weights = section.columns.map(c => ['Department','Program','Category'].includes(c) ? 3 : 1.2);
      const total = weights.reduce((a,b)=>a+b,0), widths = weights.map(w => width*w/total);
      function row(cells, heading = false) {
        doc.font(heading?'Helvetica-Bold':'Helvetica').fontSize(8);
        const wrapped = cells.map((v,i) => lines(v,widths[i]-10));
        const length = Math.max(1,...wrapped.map(l => l.length));
        let offset = 0;
        while (offset<length) {
          if (y+20>bottom) { page(); if (!heading) tableHeader(); }
          const count = Math.min(length-offset,Math.floor((bottom-y-8)/10));
          const height = count*10+8;
          if (heading) doc.rect(left,y,width,height).fill('#eee8e8');
          doc.fillColor('#333333').font(heading?'Helvetica-Bold':'Helvetica').fontSize(8);
          let x = left;
          wrapped.forEach((cell,i) => { for (let j=0;j<count;j++) if (cell[offset+j]!==undefined) doc.text(cell[offset+j],x+5,y+4+j*10,{width:widths[i]-10,lineBreak:false}); x+=widths[i]; });
          y+=height; doc.moveTo(left,y).lineTo(left+width,y).strokeColor('#dddddd').stroke(); offset+=count;
        }
      }
      function tableHeader() { paragraph(section.title,true); row(section.columns,true); }
      if (y+80>bottom) page();
      tableHeader();
      if (!section.rows.length) paragraph('No matching records.');
      for (const cells of section.rows) row(cells);
      y+=14;
    }
    paragraph('Definitions and scope',true);
    for (const note of report.notes) paragraph(note);
    const range = doc.bufferedPageRange();
    for (let i=0;i<range.count;i++) {
      doc.switchToPage(i); doc.font('Helvetica').fontSize(7).fillColor('#666666');
      const margin = doc.page.margins.bottom; doc.page.margins.bottom=0;
      doc.text('EVSU | Page '+(i+1)+' of '+range.count,left,doc.page.height-26,{width,align:'right',lineBreak:false});
      doc.page.margins.bottom=margin;
    }
    doc.end();
  });
}
module.exports = { pdf };
