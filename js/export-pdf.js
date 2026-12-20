// PDF-vienti: jsPDF + jspdf-autotable, luodaan kokonaan puhelimessa.
(function () {
  "use strict";

  const HEAD = [198, 217, 241];   // sama sininen kuin Excel-pohjassa
  const TOTAL = [255, 255, 0];    // sama keltainen kuin Excel-pohjassa
  const SECTION = [217, 217, 217];
  const BAD_ROW = [251, 229, 227];

  function fiDate(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return `${d}.${m}.${y}`;
  }

  function fmtPct(idx) {
    if (idx === null) return "–";
    return (idx * 100).toLocaleString("fi-FI", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " %";
  }

  async function exportPdf(data, baseName) {
    const jsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDF) throw new Error("jsPDF-kirjasto puuttuu");
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    if (typeof doc.autoTable !== "function") throw new Error("jspdf-autotable-kirjasto puuttuu");

    const left = 14;
    doc.setProperties({ title: "TR-mittari – " + (data.kohde || "") + " " + fiDate(data.pvm) });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("TR-mittari – Toimitilojen puhtaanapidon laatu", left, 18);

    doc.setFontSize(10);
    const meta = [
      ["Laadunarviointi suoritettu pvm:", fiDate(data.pvm)],
      ["Rakennus/kohde:", data.kohde],
      ["Osallistujat:", data.osallistujat.join(", ")],
    ];
    let y = 27;
    meta.forEach(([k, v]) => {
      doc.setFont("helvetica", "bold");
      doc.text(k, left, y);
      doc.setFont("helvetica", "normal");
      const lines = doc.splitTextToSize(v || "", 120);
      doc.text(lines.length ? lines : [""], left + 58, y);
      y += 5.5 * Math.max(1, lines.length);
    });
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text("Arvosteltavia tarkkailupisteitä 5–10 / valvojan suunnittelema kierros", left, y + 1);
    doc.setTextColor(0);

    const body = [];
    data.rows.forEach((r) => {
      if (r.section) {
        body.push([{ content: r.section, colSpan: 4, styles: { fillColor: SECTION, fontStyle: "bold" } }]);
        return;
      }
      const row = [r.label, r.ok || "", r.ei || "", r.note || ""];
      row._bad = r.ei > 0;
      body.push(row);
    });
    const t = data.totals;
    body.push([
      { content: "Yhteensä", styles: { fontStyle: "bold", fillColor: TOTAL } },
      { content: String(t.ok), styles: { fontStyle: "bold", fillColor: TOTAL, halign: "center" } },
      { content: String(t.ei), styles: { fontStyle: "bold", fillColor: TOTAL, halign: "center" } },
      { content: "", styles: { fillColor: [255, 255, 255] } },
    ]);
    body.push([
      { content: "TR-indeksi", styles: { fontStyle: "bold", fillColor: TOTAL } },
      { content: fmtPct(t.idx), colSpan: 2, styles: { fontStyle: "bold", fillColor: TOTAL, halign: "center" } },
      { content: "", styles: { fillColor: [255, 255, 255] } },
    ]);

    doc.autoTable({
      startY: y + 5,
      margin: { left, right: 14, bottom: 16 },
      head: [["TARKISTETTAVAT ASIAT", "KUNNOSSA\n(OIKEIN)", "EI KUNNOSSA\n(VÄÄRIN)", "MUUT HUOMIOT"]],
      body,
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 1.05, bottom: 1.05, left: 1.6, right: 1.6 }, lineColor: [60, 60, 60], lineWidth: 0.2, valign: "middle", textColor: 20 },
      headStyles: { fillColor: HEAD, textColor: 0, fontStyle: "bold", fontSize: 8, halign: "center" },
      columnStyles: {
        0: { cellWidth: 68 },
        1: { cellWidth: 20, halign: "center" },
        2: { cellWidth: 20, halign: "center" },
        3: { cellWidth: "auto" },
      },
      didParseCell: (h) => {
        if (h.section === "head" && h.column.index === 0) h.cell.styles.halign = "left";
        if (h.section === "body" && h.row.raw && h.row.raw._bad) h.cell.styles.fillColor = BAD_ROW;
        if (h.section === "body" && h.row.raw && h.row.raw._bad && h.column.index === 2) {
          h.cell.styles.fontStyle = "bold";
          h.cell.styles.textColor = [179, 38, 30];
        }
      },
    });

    const pages = doc.getNumberOfPages();
    const created = new Date().toLocaleString("fi-FI", { dateStyle: "short", timeStyle: "short" });
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(110);
      doc.text("Luotu " + created, left, 290);
      doc.text(`Sivu ${i} / ${pages}`, 196, 290, { align: "right" });
    }

    window.TRExport.download(doc.output("blob"), baseName + ".pdf");
  }

  window.TRExport = Object.assign(window.TRExport || {}, { pdf: exportPdf });
})();
