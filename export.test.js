import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {unzipSync,strFromU8} from "fflate";
const source=readFileSync(new URL("./export.js",import.meta.url),"utf8").replace('"/zip.js"',JSON.stringify(import.meta.resolve("fflate")));
const {download}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const report={id:"12345678-test",date:"2026-12-28T00:00:00.000Z",title:"A & B",school:"=Demo",rounds:[{round:1,teams:[{name:"Red Rocket",count:1,d:10,rank:1,earned:100,score:100}]}]};
function mockPage(picker){
  class Element extends EventTarget {
    constructor(tag){super();this.tag=tag;this.children=[];this.style={};this.dataset={};}
    setAttribute(k,v){this[k]=v}
    append(...items){this.children.push(...items)}
    querySelector(selector){return selector.endsWith(" a")?this.children[0]?.children.find(e=>e.tag==="a"):this.children[0]}
    click(){this.clicked=(this.clicked||0)+1;return this.onclick()}
    scrollIntoView(){}
  }
  const dialog=new Element("dialog"),row=new Element("div");
  const trigger={parentElement:row,closest:()=>dialog};
  globalThis.window={showSaveFilePicker:picker};
  globalThis.document={createElement:t=>new Element(t)};
  download(report,trigger);
  const [status,link,save]=row.children[0].children;
  return {status,link,save,trigger,close:()=>{dialog.dispatchEvent(new Event("close"));delete globalThis.document;delete globalThis.window}};
}
test("download stays available for retry and is released when history closes",async()=>{
  const {link,save,trigger,close}=mockPage();
  assert.equal(link.download,"Reindeer-2026-12-28-12345678.xlsx");
  assert.equal(save,undefined);assert.equal(link.clicked,1);
  download(report,trigger);assert.equal(link.clicked,2);
  const zip=unzipSync(new Uint8Array(await (await fetch(link.href)).arrayBuffer()));
  const xml=strFromU8(zip["xl/worksheets/sheet1.xml"]);
  assert.ok(xml.includes("A &amp; B")&&xml.includes("=Demo")&&!xml.includes("<f>")&&xml.includes("Red Rocket"));
  close();await assert.rejects(fetch(link.href));
});
test("Save As only reports success after closing the file",async()=>{
  let written,finished=false;
  const {status,save,close}=mockPage(async opts=>({name:opts.suggestedName,createWritable:async()=>({
    write:async blob=>{written=blob.size;assert.ok(!status.textContent.startsWith("บันทึกไฟล์ "))},
    close:async()=>{assert.ok(!status.textContent.startsWith("บันทึกไฟล์ "));finished=true}
  })}));
  await save.click();assert.ok(finished&&written>1000);assert.match(status.textContent,/xlsx แล้ว$/);assert.equal(save.disabled,false);close();
});
test("cancel and disk failure leave retry available",async()=>{
  let attempts=0,aborted=false;
  const {status,save,link,close}=mockPage(async()=>{
    if(!attempts++)throw new DOMException("cancel","AbortError");
    return {createWritable:async()=>({write:async()=>{throw Error("disk")},abort:async()=>{aborted=true}})};
  });
  await save.click();assert.match(status.textContent,/ยกเลิก/);
  await save.click();assert.ok(aborted);assert.match(status.textContent,/ไม่ได้/);
  assert.equal(save.disabled,false);assert.equal(link.clicked,1);close();
});
