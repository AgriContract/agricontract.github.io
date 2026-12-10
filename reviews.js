'use strict';

function reviewCard(title, entry) {
  return h('article', {class:'card partner-review'},
    h('h2', {}, title),
    h('div', {class:'review-meta'}, h('strong', {}, t('reviewStars')(entry.rating)),
      h('time', {datetime:entry.created_at}, when(entry.created_at))),
    entry.comment ? h('p', {}, entry.comment) : null);
}

function reviewLoadError(error, back, tab) {
  const restricted = [403,404].includes(error.status);
  shell({title:t('partnerReviews'), back, tab, body:h('section', {class:'card'},
    h('p', {role:'alert'}, t(restricted ? 'reviewUnavailable' : 'reviewLoadError')),
    restricted ? null : h('button', {class:'btn ghost', onclick:render}, t('msg_retry')))});
}

async function contractReviewsScreen(id) {
  const path = '/contracts/' + id + '/reviews', here = location.hash, back = '#/contract/' + id;
  async function load(notice) {
    try {
      const data = await api('GET', path);
      if (location.hash === here) show(data, notice);
    } catch (e) {
      if (location.hash === here && e.message !== 'login') reviewLoadError(e, back, 'contracts');
    }
  }

  function form(partner) {
    const selection = h('span', {class:'hint', 'aria-live':'polite'});
    const ratings = [1,2,3,4,5].map(value => h('input', {type:'radio', name:'rating', value,
      required:true, 'aria-label':t('reviewStars')(value), onchange:() => {selection.textContent = t('reviewStars')(value);}}));
    const comment = h('textarea', {class:'in', rows:3, maxlength:500});
    const error = h('p', {class:'err', role:'alert'});
    const fields = h('fieldset', {class:'plan-fields'},
      h('legend', {}, t('reviewRating')),
      h('div', {class:'rating-options'}, ratings.map(input =>
        h('label', {}, input, h('span', {'aria-hidden':'true'}, '★')))),
      selection, h('label', {class:'f'}, t('reviewComment'), comment),
      h('p', {class:'hint'}, t('reviewVisibility')),
      h('button', {type:'submit', class:'btn primary'}, t('reviewPost')));
    return h('form', {class:'card partner-review', onsubmit:async event => {
      event.preventDefault();
      if (fields.disabled) return;
      const chosen = ratings.find(input => input.checked);
      if (!chosen) { error.textContent = t('reviewChoose'); ratings[0].focus(); return; }
      fields.disabled = true;
      error.textContent = '';
      try {
        const data = await api('POST', path, {rating:Number(chosen.value), comment:comment.value.trim()});
        if (location.hash === here) show(data, 'reviewPosted');
      } catch (e) {
        if (location.hash !== here || e.message === 'login') return;
        if (e.status === 409) await load('reviewAlready');
        else error.textContent = t('requestSaveError');
      } finally { fields.disabled = false; }
    }}, h('h2', {}, t('ratePartner')(partner)), fields, error);
  }

  function show(data, notice) {
    const partner = orgName(data.partner);
    const confirmation = notice ? h('p', {class:'note', role:'status', tabindex:-1}, t(notice)) : null;
    shell({title:t('partnerReviews'), tab:'contracts', back, top:h('small', {}, data.ref), body:[
      confirmation,
      data.mine ? reviewCard(t('reviewSent')(partner), data.mine) : form(partner),
      data.received ? reviewCard(t('reviewFrom')(partner), data.received) :
        h('p', {class:'card hint'}, t('reviewWaiting')(partner))
    ]});
    if (confirmation) confirmation.focus();
  }
  await load();
}

async function orgReviewsScreen(id) {
  const here = location.hash;
  const own = Number(id) === S.me.org_id;
  const tab = own ? 'me' : S.me.role === 'coop' ? 'buyers' : 'coops';
  const list = '#/' + tab;
  try {
    const data = await api('GET', '/orgs/' + id + '/reviews');
    if (location.hash !== here) return;
    const entries = data.reviews;
    const back = tab === 'coops' && data.org.type === 'coop' ? '#/coop/' + id : list;
    shell({title:t('partnerReviews'), tab, back, top:h('small', {}, orgName(data.org)), body:entries.length ? [
      h('p', {class:'card review-summary'}, reviewScore(entries.reduce((sum, r) => sum + r.rating, 0) / entries.length, entries.length)),
      entries.map(r => reviewCard(t('reviewFrom')(orgName(r)), r))
    ] : h('p', {class:'card'}, t('reviewEmpty'))});
  } catch (e) {
    if (location.hash === here && e.message !== 'login') reviewLoadError(e, list, tab);
  }
}
