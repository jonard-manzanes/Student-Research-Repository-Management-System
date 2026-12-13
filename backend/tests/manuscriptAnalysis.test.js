const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {PDFDocument,StandardFonts}=require('pdf-lib');
const {extractPdfText}=require('../src/services/pdfTextService');
const textCache=require('../src/services/manuscriptAnalysisTextCache');
const {detectChapters,pageChunk}=require('../src/services/manuscriptAnalysisService');

test('extracts selectable text from every PDF page and reuses unchanged extraction',async()=>{
  const document=await PDFDocument.create();const font=await document.embedFont(StandardFonts.Helvetica);
  for(let page=1;page<=24;page++){const sheet=document.addPage();sheet.drawText(page===24?'LAST PAGE EVIDENCE':`PAGE ${page} FULL MANUSCRIPT CONTENT`,{x:40,y:740,size:12,font});}
  const buffer=Buffer.from(await document.save());
  const first=await extractPdfText(buffer,{purpose:'manuscript_analysis'});
  const second=await extractPdfText(buffer,{purpose:'manuscript_analysis'});
  assert.equal(first.length,24);assert.equal(first[0].page,1);assert.equal(first.at(-1).page,24);
  assert.match(first.at(-1).text,/LAST PAGE EVIDENCE/);assert.strictEqual(first,second);
});

test('detects variable chapter counts with Roman and Arabic numbering without fixed titles',()=>{
  const pages=[
    {page:1,text:'TABLE OF CONTENTS\nCHAPTER I Introduction ........ 4\nCHAPTER II Literature Review ........ 15'},
    {page:4,text:'CHAPTER I\nIntroduction\nContext for the research.'},
    {page:15,text:'CHAPTER II\nLiterature Review\nPrior work.'},
    {page:31,text:'CHAPTER 3: Methods\nParticipants and instruments.'},
    {page:48,text:'CHAPTER IV\nResults\nReported values.'},
    {page:62,text:'CHAPTER 5 - Discussion\nInterpretation.'},
    {page:75,text:'CHAPTER VI\nConclusions\nFinal points.'},
    {page:83,text:'CHAPTER VII\nAppendix Material\nAdditional material.'},
  ];
  const result=detectChapters(pages);
  assert.equal(result.length,7);assert.deepEqual(result.map(item=>item.number),['I','II','3','IV','5','VI','VII']);
  assert.equal(result[0].title,'Introduction');assert.equal(result.at(-1).endPage,83);
});

test('splits oversized chapter content into bounded chunks and retains page references',()=>{
  const chunks=pageChunk([{page:8,text:'A'.repeat(12000)},{page:9,text:'B'.repeat(2000)}],5000);
  assert.ok(chunks.length>=3);assert.ok(chunks.every(chunk=>chunk.reduce((total,page)=>total+page.text.length,0)<=5000));
  assert.ok(chunks.flat().some(page=>page.page===8));assert.ok(chunks.flat().some(page=>page.page===9));
});

test('private page-text cache survives repeated reads and does not re-extract unchanged PDFs',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'manuscript-analysis-cache-'));
  const previous=process.env.MANUSCRIPT_ANALYSIS_TEXT_CACHE_DIR;process.env.MANUSCRIPT_ANALYSIS_TEXT_CACHE_DIR=directory;
  try{
    let extractions=0;const pages=[{page:1,text:'CHAPTER I\nEvidence'}];const hash='a'.repeat(64);
    assert.deepEqual(await textCache.get(hash,async()=>{extractions++;return pages;}),pages);
    assert.deepEqual(await textCache.get(hash,async()=>{extractions++;return [];}),pages);
    assert.equal(extractions,1);
  }finally{
    if(previous===undefined)delete process.env.MANUSCRIPT_ANALYSIS_TEXT_CACHE_DIR;else process.env.MANUSCRIPT_ANALYSIS_TEXT_CACHE_DIR=previous;
    await fs.rm(directory,{recursive:true,force:true});
  }
});
