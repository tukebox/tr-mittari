// Excel-vienti: täyttää template/tr-mittari-pohja.xlsx -pohjan arvot suoraan XML:ään,
// jolloin muotoilut, yhdistetyt solut ja logo säilyvät.
(function () {
  "use strict";

  const TEMPLATE_URL = "template/tr-mittari-pohja.xlsx";
  const SHEET = "xl/worksheets/sheet1.xml";
  const KUUKAUDET = ["tammikuu", "helmikuu", "maaliskuu", "huhtikuu", "toukokuu", "kesäkuu",
    "heinäkuu", "elokuu", "syyskuu", "lokakuu", "marraskuu", "joulukuu"];

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      // XML 1.0 ei salli useimpia ohjausmerkkejä
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  }

  function excelSerial(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
  }

  function colRow(ref) {
    const m = /^([A-Z]+)(\d+)$/.exec(ref);
    return { col: m[1], row: Number(m[2]) };
  }

  // Korvaa solun sisältö (säilyttää tyylin s="..") tai lisää solun riville.
  function setCell(xml, ref, inner, type, style) {
    const tAttr = type ? ` t="${type}"` : "";
    const re = new RegExp(`<c r="${ref}"([^>/]*)(?:/>|>[\\s\\S]*?</c>)`);
    if (re.test(xml)) {
      return xml.replace(re, (all, attrs) => {
        attrs = attrs.replace(/\s*t="[^"]*"/, "");
        if (style) attrs = attrs.replace(/\s*s="[^"]*"/, "") + ` s="${style}"`;
        return `<c r="${ref}"${attrs}${tAttr}>${inner}</c>`;
      });
    }
    const { row } = colRow(ref);
    const rowRe = new RegExp(`(<row r="${row}"[^>]*>)([\\s\\S]*?)(</row>)`);
    if (!rowRe.test(xml)) throw new Error("Pohjasta puuttuu rivi " + row);
    // Rivien solut ovat jo sarakejärjestyksessä ja lisättävät solut ovat aina viimeisiä (sarake D)
    return xml.replace(rowRe, (all, open, cells, close) => `${open}${cells}<c r="${ref}" s="${style || 11}"${tAttr}>${inner}</c>${close}`);
  }

  const num = (xml, ref, n) => setCell(xml, ref, `<v>${n}</v>`);
  const str = (xml, ref, s, style) => setCell(xml, ref, `<is><t xml:space="preserve">${esc(s)}</t></is>`, "inlineStr", style);
  const NOTE_STYLE = "34"; // pohjan tyyli: reunat + rivitys (wrapText)
  const formula = (xml, ref, f, cached) =>
    setCell(xml, ref, `<f>${esc(f)}</f>${cached === null || cached === undefined ? "" : `<v>${cached}</v>`}`);

  // Pitkät huomiot: kasvatetaan rivin korkeutta, jotta teksti näkyy (sarake D ≈ 90 merkkiä/rivi)
  function growRow(xml, row, text) {
    const lines = String(text).split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 85)), 0);
    const ht = Math.max(30, lines * 15 + 4);
    return xml.replace(new RegExp(`<row r="${row}"([^>]*?) ht="([\\d.]+)"`), (all, pre, old) =>
      `<row r="${row}"${pre} ht="${Math.max(ht, Number(old))}"`);
  }

  async function exportXlsx(data, baseName) {
    if (!window.JSZip) throw new Error("JSZip-kirjasto puuttuu");
    const res = await fetch(TEMPLATE_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error("Excel-pohjan lataus epäonnistui (" + res.status + ")");
    const zip = await JSZip.loadAsync(await res.arrayBuffer());
    let x = await zip.file(SHEET).async("string");

    // Otsikkotiedot
    if (data.pvm) x = num(x, "C9", excelSerial(data.pvm));
    if (data.kohde) x = str(x, "C10", data.kohde);
    if (data.osallistujat[0]) x = str(x, "C11", data.osallistujat[0]);
    if (data.osallistujat.length > 1) x = str(x, "C12", data.osallistujat.slice(1).join(", "));

    // Rivit
    data.rows.forEach((r) => {
      if (r.section) return;
      if (r.custom) {
        const prefix = r.row === 46 ? "muut. " : "30. ";
        x = str(x, "A" + r.row, prefix + r.label);
      }
      if (r.ok > 0) x = num(x, "B" + r.row, r.ok);
      if (r.ei > 0) x = num(x, "C" + r.row, r.ei);
      if (r.note) {
        x = str(x, "D" + r.row, r.note, NOTE_STYLE);
        x = growRow(x, r.row, r.note);
      }
    });

    // Summat ja TR-indeksi kaavoina + valmiiksi lasketut arvot
    const t = data.totals;
    x = formula(x, "B48", "SUM(B16:B47)", t.ok);
    x = formula(x, "C48", "SUM(C16:C47)", t.ei);
    x = formula(x, "B49", 'IF(B48+C48=0,"",B48/(B48+C48))', t.idx === null ? null : t.idx);
    zip.file(SHEET, x);

    // Välilehden nimi kuukauden mukaan, esim. "joulukuu 2026"
    if (data.pvm) {
      const [y, m] = data.pvm.split("-").map(Number);
      const name = `${KUUKAUDET[m - 1]} ${y}`;
      const wb = await zip.file("xl/workbook.xml").async("string");
      zip.file("xl/workbook.xml", wb.replace('name="TR-mittari"', `name="${esc(name)}"`));
      const app = await zip.file("docProps/app.xml").async("string");
      zip.file("docProps/app.xml", app.replace("<vt:lpstr>TR-mittari</vt:lpstr>", `<vt:lpstr>${esc(name)}</vt:lpstr>`));
    }

    const blob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    window.TRExport.download(blob, baseName + ".xlsx");
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  window.TRExport = Object.assign(window.TRExport || {}, { xlsx: exportXlsx, download, _excelSerial: excelSerial });
})();
