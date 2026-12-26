import { cellText, type ExportTable } from "./export-table";

/**
 * A table on paper: the browser's print window (its "Save as PDF" makes a PDF whose words can be selected, which the
 * downloaded one, ./table-pdf.ts, can't). The whole table is put on a sheet of its own that only the paper shows (`.print-sheet` in
 * styles.css), so every row is there, not only the list's page on the screen, and the first row is on every page.
 * `fileName` is the name the window offers for the PDF.
 */
export function printTable(table: ExportTable, fileName: string) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const sheet = el("section");
  sheet.className = "print-sheet";
  sheet.dir = table.lang === "ar" ? "rtl" : "ltr";
  sheet.append(el("h1", table.title), el("p", table.note));

  const total = table.columns.reduce((n, c) => n + c.width, 0);
  const grid = el("table");
  const cols = el("colgroup");
  for (const c of table.columns) {
    const col = el("col");
    col.style.width = `${(c.width / total) * 100}%`;
    cols.append(col);
  }
  const head = el("thead");
  const names = el("tr");
  names.append(...table.columns.map((c) => el("th", c.label)));
  head.append(names);
  const body = el("tbody");
  for (const r of table.rows) {
    const tr = el("tr");
    tr.append(
      ...r.map((c) => {
        const td = el("td", cellText(c, table.lang));
        td.dir = "auto"; // an English title or file name inside an Arabic page
        return td;
      }),
    );
    body.append(tr);
  }
  grid.append(cols, head, body);
  sheet.append(grid);

  const pageTitle = document.title;
  let open = true;
  const done = () => {
    if (!open) return;
    open = false;
    window.removeEventListener("afterprint", done);
    sheet.remove();
    document.body.classList.remove("printing-sheet");
    document.title = pageTitle;
  };
  document.body.append(sheet);
  document.body.classList.add("printing-sheet");
  document.title = fileName;
  window.addEventListener("afterprint", done);
  window.print();
  // Some phones don't send "afterprint": clean up soon anyway (the print window has copied the page by then).
  setTimeout(done, 1500);
}
