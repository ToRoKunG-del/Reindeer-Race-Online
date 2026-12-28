import {zipSync,strToU8} from "/zip.js";
const escape=s=>String(s).replace(/[\x00-\x08\x0b-\x1f]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
export function workbook(report){
  const rows=[["กิจกรรม","โรงเรียน","วันที่","รอบ","ทีม","คน","ระยะ (ม.)","อันดับ","คะแนนรอบ","คะแนนรวม"]];
  for(const round of report.rounds)
    for(const t of round.teams)
      rows.push([report.title,report.school,new Date(report.date).toLocaleDateString("th-TH"),round.round,t.name,t.count,Math.round(t.d*100)/100,t.count?t.rank:"–",t.earned,t.score]);
  // All strings are literal cells, including values beginning with formula characters.
  const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1);
    return '<c r="'+ref+'" '+(typeof v==="number"?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t>'+escape(v)+'</t></is>')+'</c>';
  }).join("")+'</row>').join("");
  const base='http://schemas.openxmlformats.org/',sheet=base+'spreadsheetml/2006/main',rel=base+'officeDocument/2006/relationships';
  const relationship=(kind,to)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+to+'"/></Relationships>';
  const files={
    "[Content_Types].xml":'<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":relationship("officeDocument","xl/workbook.xml"),
    "xl/workbook.xml":'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Results" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":relationship("worksheet","worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheet+'"><cols><col min="1" max="2" width="30" customWidth="1"/><col min="3" max="10" width="18" customWidth="1"/></cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:J'+rows.length+'"/></worksheet>'
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name,data])=>[name,strToU8(data)])));
}
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Keep the actual download link available throughout the dialog. A browser can
// ask where to save long after a click, so a short expiry loses valid retries.
export function download(report, trigger) {
  const dialog = trigger?.closest("dialog.reports");
  if (!dialog) return;
  const row = trigger.parentElement;
  const previous = row.querySelector("[data-excel] a");
  if (previous) return previous.click();
  row.querySelector("[data-excel]")?.remove();
  const panel = document.createElement("div");
  panel.className = "bar";
  panel.dataset.excel = "";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  status.style.flexBasis = "100%";
  panel.append(status);
  panel.style.flexBasis = "100%";
  panel.style.overflowWrap = "anywhere";
  row.append(panel);
  try {
    const name = "Reindeer-" + report.date.slice(0,10) + "-" + report.id.slice(0,8) + ".xlsx";
    const file = new Blob([workbook(report)], {type: XLSX});
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(file);
    link.textContent = "ดาวน์โหลดอีกครั้ง";
    const release = () => URL.revokeObjectURL(link.href);
    dialog.addEventListener("close", release, {once:true});
    panel.append(link);
    const hint = () => {
      status.textContent = "ตรวจไฟล์ " + name + " ในรายการดาวน์โหลด หากมีหน้าต่างให้เลือกที่เก็บ ให้กดบันทึก";
    };
    link.onclick = hint;
    if (typeof window.showSaveFilePicker === "function") {
      const save = document.createElement("button");
      save.type = "button";
      save.textContent = "บันทึกเป็น…";
      save.onclick = async () => {
        save.disabled = true;
        status.textContent = "เลือกที่เก็บไฟล์ Excel แล้วกดบันทึก";
        let stream;
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: name,
            types: [{description: "Excel Workbook", accept: {[XLSX]: [".xlsx"]}}]
          });
          stream = await handle.createWritable();
          await stream.write(file);
          await stream.close();
          status.textContent = "บันทึกไฟล์ " + handle.name + " แล้ว";
        } catch (error) {
          if (stream) await stream.abort().catch(() => {});
          status.textContent = error.name === "AbortError" ? "ยกเลิกการบันทึกแล้ว" :
            "บันทึกไฟล์ไม่ได้ ลองเลือกที่เก็บใหม่ หรือกดดาวน์โหลดอีกครั้ง";
        } finally {
          save.disabled = false;
        }
      };
      panel.append(save);
    }
    link.click();
    panel.scrollIntoView({block:"nearest"});
  } catch {
    status.textContent = "สร้างไฟล์ Excel ไม่สำเร็จ กรุณาเปิดประวัติแล้วลองอีกครั้ง";
  }
}
