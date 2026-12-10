'use strict';

// Keep selected media on this device until the user taps Send.
function chatMedia(otherId, report) {
  const limit = 5 * 1024 * 1024;
  const urls = new Set();
  const preview = h('div', {class:'media-preview', 'aria-live':'polite'});
  const tools = h('fieldset', {class:'media-tools', 'aria-label':t('msg_attach')});
  const node = h('div', {class:'chat-media'}, tools, preview);
  let draft = null, previewUrl = '', recorder = null, timeout, closed = false, version = 0, busy = false;
  const objectUrl = blob => { const url = URL.createObjectURL(blob); urls.add(url); return url; };
  function reset() {
    version++;
    clearTimeout(timeout);
    if (recorder) {
      if (recorder.state !== 'inactive') recorder.stop();
      recorder.stream.getTracks().forEach(track => track.stop());
      recorder = null;
    }
    if (previewUrl) { URL.revokeObjectURL(previewUrl); urls.delete(previewUrl); previewUrl = ''; }
    draft = null;
    busy = false;
    tools.disabled = false;
    preview.replaceChildren();
  }
  const cancel = () => h('button', {class:'media-link', type:'button', onclick:reset}, t('cancel'));
  function stage(blob, kind, name) {
    if (!blob.size || blob.size > limit) { reset(); report(t('msg_size')); return; }
    const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
    draft = {blob, kind, name, requestId};
    busy = false;
    tools.disabled = true;
    let media = null;
    if (kind !== 'file') {
      previewUrl = objectUrl(blob);
      media = kind === 'voice' ? h('audio', {src:previewUrl, controls:true}) : h('img', {src:previewUrl, alt:t('msg_photo')});
    }
    preview.replaceChildren(h('span', {}, kind === 'voice' ? t('msg_voice') : name), media, cancel());
  }
  function picker(kind, accept) {
    const input = h('input', {type:'file', accept, hidden:true});
    input.addEventListener('change', async () => {
      const file = input.files[0]; if (!file) return;
      input.value = '';
      reset(); report('');
      const token = version;
      busy = tools.disabled = true;
      try {
        const blob = kind === 'photo' ? await shrink(file) : file;
        if (!closed && token === version) stage(blob, kind, kind === 'photo' ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : file.name);
      } catch (e) { if (!closed && token === version) { reset(); report(t('msg_attachError')); } }
    });
    return input;
  }
  const photo = picker('photo','image/*'), file = picker('file'), audioFile = picker('voice','audio/*');
  async function record() {
    report('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { audioFile.click(); return; }
    reset();
    const token = version;
    busy = tools.disabled = true;
    preview.replaceChildren(t('msg_micWait'), cancel());
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (closed || version !== token) { stream.getTracks().forEach(track => track.stop()); return; }
      const rec = new MediaRecorder(stream);
      recorder = rec;
      const chunks = [];
      let size = 0;
      rec.ondataavailable = e => {
        size += e.data.size;
        if (size <= limit) chunks.push(e.data);
        else if (rec.state !== 'inactive') rec.stop();
      };
      rec.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (closed || version !== token) return;
        recorder = null; clearTimeout(timeout);
        if (size > limit) { reset(); report(t('msg_size')); return; }
        const type = rec.mimeType || chunks[0]?.type || 'audio/webm';
        stage(new Blob(chunks, {type}), 'voice', 'voice.' + (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'));
      };
      rec.onerror = () => { if (version === token) { reset(); report(t('msg_micError')); } };
      rec.start(500);
      const stop = () => { if (rec.state === 'recording') rec.stop(); };
      timeout = setTimeout(stop, 120000);
      preview.replaceChildren(h('b', {}, t('msg_recording')), h('button', {class:'media-link', onclick:stop}, t('msg_stop')), cancel());
    } catch (e) {
      stream?.getTracks().forEach(track => track.stop());
      if (closed || version !== token) return;
      reset(); report(t('msg_micError'));
      preview.replaceChildren(h('button', {class:'media-link', onclick:() => audioFile.click()}, t('msg_audioFile')));
    }
  }
  for (const [label, action] of [['msg_voice',record], ['msg_photo',()=>photo.click()], ['msg_file',()=>file.click()]]) {
    tools.append(h('button', {type:'button', class:'media-link', onclick:action}, t(label)));
  }
  tools.append(photo, file, audioFile);

  async function send(body) {
    const selected = draft;
    const data = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(selected.blob);
    });
    return api('POST', '/messages/' + otherId + '/attachments', {body, kind:selected.kind, name:selected.name, request_id:selected.requestId, data});
  }

  function attachment(m) {
    if (!m.attachment_kind) return null;
    const kind = m.attachment_kind;
    const container = h('div', {class:'chat-attachment'});
    const open = h('button', {class:'media-open', onclick:async () => {
      open.disabled = true; report('');
      try {
        const response = await fetch('/api/messages/' + otherId + '/attachments/' + m.id, {credentials:'same-origin'});
        if (!response.ok) throw new Error('attachment');
        const blob = await response.blob();
        if (closed) return;
        const url = objectUrl(blob);
        if (kind === 'voice') {
          const player = h('audio', {src:url, controls:true});
          container.replaceChildren(player);
          player.play().catch(() => {});
        } else if (kind === 'photo') {
          container.replaceChildren(h('img', {src:url, alt:m.attachment_name || t('msg_photo')}));
        } else {
          const link = h('a', {class:'media-open', href:url, download:m.attachment_name}, t('msg_download') + ' · ' + m.attachment_name);
          container.replaceChildren(link);
          link.click();
        }
      } catch (e) { if (!closed) report(t('msg_attachError')); }
      finally { open.disabled = false; }
    }}, kind === 'file' ? t('msg_file') + ' · ' + m.attachment_name : t(kind === 'voice' ? 'msg_play' : 'msg_viewPhoto'));
    container.append(open);
    return container;
  }
  return {node, attachment, send, reset, get draft(){return draft;}, get busy(){return busy;},
    close() { closed = true; reset(); urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); }};
}
