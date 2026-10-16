for (const extension of ['.jpg', '.webp']) require.extensions[extension] = (module, filename) => { module.exports = filename; };
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
const {verificationCodeFromQr,decodeQrPixels,readQrImage}=require('../src/utils/qrScanner.ts');
const qrcode=require('../../backend/node_modules/qrcode');
const code='12345678-1234-4234-8234-123456789abc';
test('scanner extracts identifiers without opening scanned addresses',()=>{
  for(const payload of [code,code.toUpperCase(),'https://repository.example/verify?code='+code,'http://localhost:5173/verify/'+code])assert.equal(verificationCodeFromQr(payload),code);
  for(const payload of ['not a code','javascript:alert(1)','https://example.com/login?code='+code,'https://example.com/verify?code=invalid','https://user:password@example.com/verify?code='+code])assert.equal(verificationCodeFromQr(payload),null);
});
test('scanner decodes an actual generated verification QR from image pixels',()=>{
  const url='https://repository.example/verify?code='+code;
  const qr=qrcode.create(url,{errorCorrectionLevel:'M'}),scale=6,margin=4,size=(qr.modules.size+margin*2)*scale;
  const pixels=new Uint8ClampedArray(size*size*4).fill(255);
  for(let row=0;row<qr.modules.size;row++)for(let col=0;col<qr.modules.size;col++)if(qr.modules.get(row,col)){
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
      const index=(((row+margin)*scale+dy)*size+(col+margin)*scale+dx)*4;pixels[index]=pixels[index+1]=pixels[index+2]=0;
    }
  }
  assert.equal(decodeQrPixels(pixels,size,size),url);
  assert.equal(verificationCodeFromQr(decodeQrPixels(pixels,size,size)),code);
  assert.equal(decodeQrPixels(new Uint8ClampedArray(80*80*4).fill(255),80,80),null);
});
test('image scanner rejects nonimages and oversized files before decoding',async()=>{
  await assert.rejects(readQrImage(new File(['text'],'test.txt',{type:'text/plain'})),/Choose an image/);
  await assert.rejects(readQrImage(new File([new Uint8Array(5*1024*1024+1)],'large.png',{type:'image/png'})),/no larger than 5 MB/);
});
test('public Verify offers compact modal launchers with no inline verification panels',()=>{
  const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const {MemoryRouter}=require('react-router');
  const Page=require('../src/pages/public/QrVerificationPage.tsx').default;
  const html=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(Page)));
  assert(html.includes('Scan with camera')); assert(html.includes('Upload QR image')); assert(html.includes('Enter code'));
  assert.equal((html.match(/aria-haspopup="dialog"/g)||[]).length,3);
  assert(!html.includes('role="tab"')); assert(!html.includes('type="file"')); assert(!html.includes('public-viewfinder'));
  assert(!html.includes('Verified Approved Manuscript')); assert(html.includes('How verification works'));

});

test('shared verification modal provides a labelled accessible dialog and close button',()=>{
  const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const {VerificationModal}=require('../src/components/public/VerificationModal.tsx');
  const html=renderToStaticMarkup(React.createElement(VerificationModal,{title:'Upload QR image',icon:null,onClose:()=>{}},'Upload controls'));
  assert.match(html,/role="dialog"/);assert.match(html,/aria-modal="true"/);assert.match(html,/aria-labelledby="verification-modal-title"/);
  assert.match(html,/id="verification-modal-title">Upload QR image/);assert.match(html,/aria-label="Close verification method"/);
});
