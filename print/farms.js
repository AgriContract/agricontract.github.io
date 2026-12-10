async function openFarmList() {
  const labels = window.T[LANG];
  document.title = labels.memberFarms;
  const print = document.querySelector('.toolbar button');
  print.disabled = true;
  const data = await loadData('farms');
  const report = el('article');
  const header = add(report, 'header', null, 'document-heading');
  add(header, 'h1', labels.memberFarms);
  add(header, 'p', [data.ref, data.today].join(' · '), 'meta');
  add(header, 'p', [orgName(data.coop), orgName(data.processor)].join(' · '));
  add(header, 'p', labels.farmShare(num(data.share_pct)));
  const qr = verifyQr(data);
  if (qr) header.appendChild(qr);
  if (data.farms.length) {
    const table = add(add(report, 'div', null, 'farm-table'), 'table');
    const headings = add(add(table, 'thead'), 'tr');
    for (const key of ['name', 'village', 'ha', 'variety', 'treeAge', 'expectedKg']) {
      add(headings, 'th', labels[key]).scope = 'col';
    }
    const rows = add(table, 'tbody');
    const number = value => value == null ? '—' : num(value);
    for (const farm of data.farms) {
      const row = add(rows, 'tr');
      add(row, 'th', farm.name).scope = 'row';
      for (const value of [farm.village, number(farm.ha), farm.variety, number(farm.tree_age), number(farm.expected_kg)]) {
        add(row, 'td', value || '—');
      }
    }
    const totals = data.totals;
    add(report, 'p', labels.farmTotals(num(totals.farms), num(totals.ha),
      totals.expected_t.toLocaleString('en-US', {maximumFractionDigits:3})));
  } else {
    add(report, 'p', labels.farmEmpty);
  }
  document.querySelector('main').replaceChildren(report);
  print.disabled = false;
}

openFarmList().catch(fail);
