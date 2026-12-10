// Shared by contract.html and bankpack.html. Each printout is ONE language: ?lang=km (default) or ?lang=en.
const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'km';
document.documentElement.lang = LANG;
const L = (km, en) => (LANG === 'en' ? en : km);

const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = String(text); if (cls) n.className = cls; return n; };
const add = (parent, tag, text, cls) => { const n = el(tag, text, cls); parent.appendChild(n); return n; };
const num = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const MON_KM = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];
const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = ym => `${L(MON_KM, MON_EN)[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;
const orgName = o => (LANG === 'en' && o.name_en) || o.name;
const when = iso => new Date(iso).toLocaleString(L('km-KH', 'en-GB'), { timeZone: 'Asia/Phnom_Penh', dateStyle: 'medium', timeStyle: 'short' });

// Toolbar: print, plus a switch to the same document in the other language. Hidden when printing.
function toolbar() {
  const bar = document.querySelector('.toolbar');
  const other = new URLSearchParams(location.search); other.set('lang', LANG === 'en' ? 'km' : 'en');
  const print = el('button', L('បោះពុម្ព', 'Print')); print.type = 'button'; print.onclick = () => window.print();
  const sw = el('a', LANG === 'en' ? 'ខ្មែរ' : 'English', 'lang-switch'); sw.href = `?${other}`;
  bar.replaceChildren(print, sw);
  document.querySelector('main p').textContent = L('កំពុងទាញទិន្នន័យ…', 'Loading…');
}

function negotiationAppendix(c) {
  const section = el('section', null, 'negotiation-appendix');
  const header = add(section, 'header', null, 'document-heading');
  add(header, 'h2', L('ប្រវត្តិចរចា', 'Negotiation history'));
  add(header, 'p', c.ref + ' · ' + L('ម៉ោងកម្ពុជា', 'Cambodia time'), 'meta');
  const entries = c.history || [];
  const who = actor => {
    if (!actor) return '';
    const role = actor.role === 'processor' ? L('រោងចក្រ', 'Processor') : actor.role === 'coop' ? L('សហគមន៍', 'Co-op') : '';
    return [role, (LANG === 'en' && actor.name_en) || actor.name_kh, actor.name, actor.position].filter(Boolean).join(' · ');
  };
  const initiator = add(section, 'div', null, 'initiator');
  add(initiator, 'span', L('ភាគីផ្ដួចផ្ដើមកិច្ចសន្យា', 'Contract initiated by'), 'field-label');
  add(initiator, 'strong', who(entries.find(e => e.initiated)?.actor) || L('មិនមានកំណត់ត្រា', 'Not recorded'));
  if (!entries.length) add(section, 'p', L('មិនមានកំណត់ត្រាចរចាសម្រាប់កិច្ចសន្យានេះទេ។', 'No negotiation events were recorded for this contract.'));
  const labels = {initiate:L('បានស្នើឱ្យរៀបចំកិច្ចសន្យា', 'Contract requested'), create:L('បានព្រាងកិច្ចសន្យា', 'Contract drafted'),
    offer:L('បានចុះហត្ថលេខា និងផ្ញើសំណើ', 'Offer signed and sent'), revised:L('បានចុះហត្ថលេខា និងផ្ញើសំណើកែប្រែ', 'Revised offer signed and sent'),
    request:L('បានស្នើកែប្រែ', 'Change requested'), sign:L('បានចុះហត្ថលេខាលើកិច្ចសន្យា', 'Contract countersigned'),
    decline:L('បានបដិសេធសំណើ', 'Offer declined')};
  for (const e of entries) {
    const item = add(section, 'section', null, 'history-entry');
    add(item, 'h3', labels[e.revised ? 'revised' : e.action]);
    add(item, 'p', [when(e.ts), who(e.actor)].filter(Boolean).join(' · '), 'event-byline');
    if (e.note) add(item, 'p', e.note);
    const terms = e.terms;
    if (terms) {
      add(item, 'p', [terms.varieties, num(terms.estimate_t) + L(' តោន', ' t'),
        L('តម្លៃអប្បបរមា ', 'Floor ') + num(terms.floor_riel) + L(' រៀល/គ.ក្រ', ' riel/kg'),
        L('បង់ក្នុង ', 'Pay within ') + num(terms.pay_days) + L(' ថ្ងៃ', ' days'),
        terms.deliver_from && terms.deliver_to ? monthOf(terms.deliver_from) + ' – ' + monthOf(terms.deliver_to) : ''
      ].filter(Boolean).join(' · '));
      add(item, 'p', [
        L('រដូវ ', 'Season ') + terms.season, L('ចំណែកផល ', 'Harvest share ') + num(terms.share_pct) + '%',
        L('សំណើម', 'Moisture') + ' ≤ ' + num(terms.moisture_max) + '%',
        L('សាច់ក្នុង', 'Kernel outturn') + ' ≥ ' + num(terms.outturn_min) + '%',
        L('វត្ថុលាយឡំ', 'Foreign matter') + ' ≤ ' + num(terms.foreign_max) + '%',
        L('កាត់ថ្លៃ ', 'Quality deduction ') + num(terms.fail_discount_riel) + L(' រៀល/គ.ក្រ', ' riel/kg'),
        terms.mediator ? L('អ្នកសម្រុះសម្រួល ', 'Mediator ') + terms.mediator : ''
      ].filter(Boolean).join(' · '));
    } else if (e.action === 'offer') {
      add(item, 'p', L('មិនមានកំណត់ត្រាលក្ខខណ្ឌនៅពេលផ្ញើសំណើនេះទេ។', 'Terms at the time of this offer were not recorded.'));
    }
  }
  return section;
}

function contractCard(c) {
  const documentCard = el('article', null, 'contract-page');
  const page = add(documentCard, 'section', null, 'contract-sheet');
  const P = orgName(c.processor), C = orgName(c.coop), mediator = c.mediator || L('អ្នកសម្រុះសម្រួលដែលភាគីទាំងពីរយល់ព្រម', 'a mediator both sides agree on');
  const code = (c.signatures && c.signatures.code) || '—';
  const header = add(page, 'header', null, 'document-heading');
  const logo = add(header, 'img', null, 'contract-logo');
  logo.src = '/logo.svg';
  logo.alt = 'AgriContract';
  add(header, 'h1', L('កិច្ចសន្យាទិញលក់ស្វាយចន្ទី', 'Cashew Purchase Contract'));
  add(header, 'p', L(`លេខ៖ ${c.ref} · កូដហត្ថលេខា៖ ${code}`, `No. ${c.ref} · Signing code: ${code}`), 'meta');
  const deliver = c.deliver_from ? L(` ប្រគល់គ្រាប់ពីខែ ${monthOf(c.deliver_from)} ដល់ខែ ${monthOf(c.deliver_to)}។`, ` Delivery from ${monthOf(c.deliver_from)} to ${monthOf(c.deliver_to)}.`) : '';
  const parties = ['processor', 'coop'].map(role => {
    const org = c[role];
    const reg = org.registration_no;
    const label = role === 'processor' ? L('ក្រុមហ៊ុនកែច្នៃ', 'Processor') : L('សហគមន៍', 'Co-op');
    const registration = reg && !/^_+$/.test(reg) ? ' (' + L('លេខចុះបញ្ជី ', 'registration no. ') + reg + ')' : '';
    return label + ' · ' + orgName(org) + registration;
  }).join('\n');
  const boxes = LANG === 'en' ? [
    ['1. Parties', parties],
    ['2. Crop and season', `Dried raw cashew nuts, variety ${c.varieties.join(' / ')}. Season: ${c.season}.${deliver}`],
    ['3. Quantity', `The co-op sells ${num(c.share_pct)}% of its members’ harvest to the processor, about ${num(c.estimate_t)} tonnes. This is an estimate, not a promise of quantity.`],
    ['4. Quality', `Moisture ≤ ${num(c.moisture_max_pct)}%. Kernel outturn ≥ ${num(c.outturn_min_pct)}%. Foreign matter ≤ ${num(c.foreign_matter_max_pct)}%. Both sides test together at delivery and keep a sealed sample.`],
    ['5. Price', `The processor’s price on delivery day, but never below ${num(c.floor_riel_per_kg)} riel/kg. If the quality fails, deduct ${num(c.fail_discount_riel_per_kg)} riel/kg, or the co-op takes the nuts back.`],
    ['6. Payment', `Pay in full to the co-op’s account within ${num(c.payment_days)} days of delivery.`],
    ['7. Dispute resolution', `Talk within 3 days. If it is not settled, ask ${mediator} to mediate within 7 days. After that, ask district arbitration or a court to decide. If one side breaks the contract twice, the other side may end it.`],
  ] : [
    ['១. ភាគី', parties],
    ['២. អ្វី និងរដូវ', `គ្រាប់ស្វាយចន្ទីស្ងួត ពូជ ${c.varieties.join(' / ')}។ រដូវ៖ ${c.season}។${deliver}`],
    ['៣. បរិមាណ', `សហគមន៍លក់ ${num(c.share_pct)}% នៃផលសមាជិក ឱ្យក្រុមហ៊ុន។ ប្រហែល ${num(c.estimate_t)} តោន។ នេះជាការប៉ាន់ស្មាន មិនមែនការសន្យាបរិមាណទេ។`],
    ['៤. គុណភាព', `សំណើម ≤ ${num(c.moisture_max_pct)}%។ សាច់ក្នុង ≥ ${num(c.outturn_min_pct)}%។ វត្ថុផ្សេងៗ ≤ ${num(c.foreign_matter_max_pct)}%។ ភាគីទាំងពីរធ្វើតេស្តជាមួយគ្នាពេលប្រគល់ និងរក្សាទុកគំរូបិទជិត។`],
    ['៥. តម្លៃ', `ប្រើតម្លៃក្រុមហ៊ុននៅថ្ងៃប្រគល់ ប៉ុន្តែមិនតិចជាង ${num(c.floor_riel_per_kg)} រៀល/គីឡូក្រាម។ បើមិនត្រូវគុណភាព បន្ថយ ${num(c.fail_discount_riel_per_kg)} រៀល/គីឡូក្រាម ឬសហគមន៍យកត្រឡប់វិញ។`],
    ['៦. ការបង់ប្រាក់', `បង់ប្រាក់ពេញទៅគណនីសហគមន៍ ក្នុងរយៈពេល ${num(c.payment_days)} ថ្ងៃក្រោយប្រគល់។`],
    ['៧. បើមានបញ្ហា', `ពិភាក្សាក្នុង ៣ ថ្ងៃ។ បើមិនចប់ សុំ ${mediator} ជួយសម្រុះសម្រួលក្នុង ៧ ថ្ងៃ។ បន្ទាប់មក សុំអាជ្ញាកណ្ដាលថ្នាក់ស្រុក ឬតុលាការដោះស្រាយ។ បើភាគីម្ខាងមិនគោរពកិច្ចសន្យា ២ ដង ភាគីម្ខាងទៀតអាចបញ្ចប់កិច្ចសន្យា។`],
  ];
  const terms = add(page, 'div', null, 'contract-terms');
  for (const [title, text] of boxes) {
    const row = add(terms, 'section', null, 'contract-clause');
    add(row, 'h2', title);
    add(row, 'p', text);
  }
  const sg = c.signatures || {};
  const signing = add(page, 'section', null, 'contract-signing');
  add(signing, 'h2', L('ហត្ថលេខាភាគីទាំងពីរ', 'Signatures'));
  const sides = add(signing, 'div', null, 'party-signatures');
  for (const role of ['processor', 'coop']) {
    const sig = sg[role];
    const side = add(sides, 'section', null, 'signing-party');
    add(side, 'span', role === 'processor' ? L('ក្រុមហ៊ុនកែច្នៃ', 'Processing company') : L('សហគមន៍កសិកម្ម', 'Agricultural cooperative'), 'field-label');
    add(side, 'h3', role === 'processor' ? P : C);
    add(side, 'span', L('តំណាង', 'Representative'), 'field-label');
    if (!sig?.at) {
      add(side, 'p', L('មិនទាន់ចុះហត្ថលេខា', 'Not signed yet'));
      continue;
    }
    if (sig.strokes) side.append(signatureGraphic(sig.strokes, L('ហត្ថលេខា', 'Signature')));
    const signingAction = role === 'processor' ? 'offer' : 'sign';
    const event = (c.history || []).filter(e => e.action === signingAction && e.actor?.role === role).pop();
    const position = event && event.actor.name === sig.by ? event.actor.position : '';
    add(side, 'p', [sig.by || L('មិនមានកំណត់ត្រាឈ្មោះ', 'Name not recorded'), position].filter(Boolean).join(' · '));
    add(side, 'p', L('បានចុះហត្ថលេខា · ', 'Signed · ') + when(sig.at) + L(' (ម៉ោងកម្ពុជា)', ' (Cambodia time)'), 'signed-at');
  }
  const qr = verifyQr(c);
  if (qr) page.appendChild(qr);
  if (sg.processor?.at && sg.coop?.at) documentCard.appendChild(negotiationAppendix(c));
  return documentCard;
}

function verifyQr(c) {
  if (!c.verify || typeof qrcode !== 'function') return null;
  const url = new URL('../verify.html', location.href);
  url.searchParams.set('r', c.verify.ref);
  url.searchParams.set('k', c.verify.key);
  const q = qrcode(0, 'M'); q.addData(url.href); q.make();
  const n = q.getModuleCount(), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `-4 -4 ${n + 8} ${n + 8}`); svg.setAttribute('class', 'qr'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', L('QR ពិនិត្យកិច្ចសន្យា', 'Verify QR code'));
  const bg = document.createElementNS(ns, 'rect'); bg.setAttribute('x', -4); bg.setAttribute('y', -4); bg.setAttribute('width', n + 8); bg.setAttribute('height', n + 8); bg.setAttribute('fill', '#fff'); svg.appendChild(bg);
  let d = '';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) d += `M${col} ${r}h1v1h-1z`;
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); path.setAttribute('fill', '#000'); svg.appendChild(path);
  const box = el('div', null, 'verify-box'); box.appendChild(svg);
  const txt = add(box, 'div');
  const link = add(txt, 'a', L('ពិនិត្យកិច្ចសន្យានេះ', 'Verify this contract'), 'verify-link');
  link.href = url.href;
  add(txt, 'p', window.agriBrowserReady
    ? L('កិច្ចសន្យាសាកល្បងនេះរក្សាទុកក្នុងកម្មវិធីរុករកនេះ។ សូមបើកតំណនៅទីនេះ ដើម្បីពិនិត្យហត្ថលេខា។',
        'This demo contract is saved in this browser. Open the link here to check its signatures.')
    : L('ស្កេនកូដ ឬបើកតំណ ដើម្បីពិនិត្យហត្ថលេខា និងលក្ខខណ្ឌកិច្ចសន្យា។',
        'Scan the code or open the link to check the signatures and contract terms.'));
  add(txt, 'p', [c.ref, c.signatures?.code].filter(Boolean).join(' · '), 'source');
  return box;
}

async function loadData(kind) {
  const params = new URLSearchParams(location.search);
  let url;
  if (params.get('sample') === '1') url = `sample/${kind}.json`;
  else { const id = params.get('id'); if (!id) throw new Error(L('សូមផ្តល់លេខសម្គាល់។', 'Missing contract id.')); url = `/api/print/${kind}/${encodeURIComponent(id)}`; }
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(L(`មិនអាចទាញទិន្នន័យបាន (${response.status})។`, `Could not load data (${response.status}).`));
  return response.json();
}
function fail(error) { document.querySelector('main').replaceChildren(el('p', error.message || L('មិនអាចបង្ហាញឯកសារ។', 'Could not display document.'), 'error')); }
toolbar();
