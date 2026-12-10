'use strict';

async function contractPlansScreen() {
  const here = location.hash;
  const [contracts, personal] = await Promise.all([
    api('GET', '/contracts'),
    S.me.role === 'coop' ? api('GET', '/planting-reminder').catch(() => null) : null
  ]);
  if (location.hash !== here) return;
  const signed = contracts.filter(c => c.status === 'signed');
  shell({title:t('planList'), back:'#/me', tab:'me', body:[
    signed.length ? h('div', {class:'list'}, signed.map(c =>
      h('button', {class:'item', onclick:() => go(`#/contract/${c.id}/plan?from=plans`)},
        h('span', {class:'ic'}, icon('doc')), h('span', {class:'mid'},
          h('b', {}, orgName(S.me.role === 'coop' ? c.processor : c.coop)), h('small', {}, c.ref)), '›')))
      : h('div', {class:'card'}, t('planNoContracts')),
    personal?.plan ? h('button', {class:'btn ghost', onclick:() => go('#/planting-reminder')}, t('planPersonal')) : null
  ]});
}

async function contractPlanScreen(id) {
  const here = location.hash, path = `/contracts/${id}/plan`;
  const back = new URLSearchParams(here.split('?')[1]).get('from') === 'plans' ? '#/plans' : `#/contract/${id}`;
  let plan;
  try { plan = await api('GET', path); }
  catch (error) {
    if (location.hash !== here) return;
    return shell({title:t('planTitle'), back, tab:'contracts', body:[h('div', {class:'card'},
      h('p', {role:'alert'}, t([403,404,409].includes(error.status) ? 'planNoAccess' : 'planLoadError')),
      h('button', {class:'btn ghost', onclick:() => render()}, t('msg_retry')))]});
  }
  if (location.hash !== here) return;

  function overview(message) {
    shell({title:t('planTitle'), back, tab:'contracts', top:h('small', {}, plan.ref), body:[
      message ? h('p', {class:'card', role:'status'}, message) : null,
      h('div', {class:'card'}, h('p', {class:'plan-intro'}, t('planHelp')),
        h('button', {class:'btn primary', onclick:() => editor(null)}, t('planAdd'))),
      plan.milestones.length ? plan.milestones.map(m => milestone(m)) : h('p', {class:'empty'}, t('planEmpty'))
    ]});
  }

  function milestone(m) {
    const updates = m.updates.map(u => h('li', {},
      h('small', {}, u.author, ' · ', when(u.created_at)), u.completed ? h('strong', {}, t('planMarked')) : null,
      u.note ? h('p', {}, u.note) : null,
      u.photo_url ? h('img', {class:'plan-photo', src:u.photo_url, loading:'lazy', alt:t('planPhotoOf')(m.title)}) : null));
    return h('section', {class:'card plan-milestone'},
      h('div', {class:'plan-heading'}, h('h2', {}, m.title), h('span', {class:'status ' + m.status}, t('plan_' + m.status))),
      h('p', {class:'hint'}, t('planDue')(plantDate(m.due_date))),
      updates.length ? h('ul', {class:'plan-history', 'aria-label':t('planProgress')}, updates) : null,
      !m.completed_at && S.me.role === 'coop'
        ? h('button', {class:'btn ghost', onclick:() => editor(m)}, t('planPost')) : null);
  }

  function editor(m) {
    const title = h('input', {class:'in', maxlength:120, required:true, placeholder:t('planExample')});
    const due = h('input', {class:'in', type:'date', required:true, min:plan.today});
    const note = h('textarea', {class:'in', maxlength:2000, rows:3});
    const file = h('input', {type:'file', accept:'image/*'});
    const complete = h('input', {type:'checkbox'});
    const error = h('p', {class:'err', role:'alert'});
    const preview = h('div', {class:'plan-preview', 'aria-live':'polite'});
    const send = h('button', {class:'btn primary', type:'submit'}, t(m ? 'planShare' : 'planAdd'));
    const controls = h('fieldset', {class:'plan-fields'}, m ? [
      h('legend', {}, m.title), h('label', {class:'f'}, t('planNote'), note),
      h('label', {class:'f'}, t('planPhoto'), file), preview,
      h('label', {class:'plan-complete'}, complete, ' ', t('planMark'))
    ] : [h('label', {class:'f'}, t('planTask'), title), h('label', {class:'f'}, t('planDeadline'), due)], send);
    let picture = '', revision = 0, requestId;
    file.addEventListener('change', async () => {
      const version = ++revision, selected = file.files[0];
      picture = ''; error.textContent = ''; preview.replaceChildren(); send.disabled = false;
      if (!selected) return;
      send.disabled = true;
      preview.textContent = t('planPhotoPreparing');
      try {
        const blob = await shrink(selected);
        if (blob.size > 3000000) throw new Error();
        const url = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(reader.error);
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
        if (version !== revision) return;
        picture = url.split(',')[1];
        preview.replaceChildren(h('img', {src:url, class:'plan-photo', alt:t('planPhotoOf')(m.title)}),
          h('button', {class:'btn ghost', type:'button', onclick:() => {
            file.value = picture = ''; requestId = null; preview.replaceChildren();
          }}, t('ph_remove')));
      } catch (_) {
        if (version === revision) {
          file.value = ''; preview.replaceChildren(); error.textContent = t('planPhotoError');
        }
      } finally { if (version === revision) send.disabled = false; }
    });
    async function submit(event) {
      event.preventDefault();
      if (controls.disabled || send.disabled) return;
      const body = m ? {note:note.value.trim(), complete:complete.checked === true} : {title:title.value.trim(), due_date:due.value};
      if (picture) body.photo = picture;
      if (m && !body.note && !picture && !body.complete) { error.textContent = t('planUpdateNeeded'); return; }
      if (!m && (!body.title || !body.due_date || body.due_date < plan.today)) {
        error.textContent = t('planTaskNeeded'); return;
      }
      controls.disabled = true; error.textContent = '';
      requestId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
      try {
        plan = await api('POST', m ? path + '/' + m.id + '/updates' : path, {...body, request_id:requestId});
        if (location.hash === here) overview(t(m ? 'planShared' : 'planAdded'));
      } catch (e) {
        error.textContent = t(e.status === 409 ? 'planChanged' : 'requestSaveError');
      } finally { controls.disabled = false; }
    }
    const form = h('form', {class:'card plan-form', onsubmit:submit, oninput:() => {requestId = null;}},
      controls, error);
    shell({title:t(m ? 'planPost' : 'planAdd'), back:here, tab:'contracts', top:h('small', {}, plan.ref), body:[form]});
  }

  overview();
}
