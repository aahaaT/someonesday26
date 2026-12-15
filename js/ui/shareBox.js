// @ts-check
/**
 * 보고서의 '공유 코드' 칸 — 처음부터 짧게 '학번 이름'(예: 30215 김하늘)
 *  - 서버(수업 코드) 또는 Claude 공유 저장소가 있으면: 보고서를 열 때 저절로 올리고, 고친 내용이 있으면 다시 올린다.
 *    모둠원은 모둠 분석에 '학번 이름'(또는 학번만)을 넣어 내 결과를 불러온다.
 *  - 둘 다 없는 곳(제출용 Demo HTML, 파일로 열기): 긴 코드(SD1.…)를 복사해 나눈다.
 */
import { encodeShare } from '../core/define.js';
import { parseStudent, shareSig, shortCode, stampLabel } from '../core/share.js';
import { backend, upload } from '../net/shares.js';
import { esc, $, copyText, toast } from './dom.js';
import { ensureThumb } from './sketch.js';

export const shareSlot = () => '<div id="share-box"></div>';

function longHTML(code, folded) {
  const box = `<div class="codebox"><input type="text" readonly value="${esc(code)}" id="sharecode" aria-label="긴 공유 코드"><button class="btn ${folded ? 'ghost' : 'primary'}" id="copy-code">긴 코드 복사</button></div>`;
  return folded
    ? `<details class="long-code"><summary>저장소 없이 쓰는 긴 코드</summary><p class="muted" style="font-size:13.5px">인터넷이 끊겼을 때나 과제 게시판에 보고서 전체를 붙여 넣을 때 써요.</p>${box}</details>`
    : box;
}

/**
 * @param {HTMLElement} root
 * @param {any} ctx
 * @param {any} share report.shareObject(ctx)
 */
export function mountShare(root, ctx, share) {
  const box = $('#share-box', root);
  if (!box) return;
  const long = encodeShare(share);
  const who = parseStudent(ctx.S().student);
  const code = shortCode(who);
  const bindLong = () => {
    $('#copy-code', box)?.addEventListener('click', async () => toast((await copyText(long)) ? '긴 공유 코드를 복사했어요.' : '복사가 막혔어요. 코드 칸을 길게 눌러 직접 복사하세요.'));
    $('#sharecode', box)?.addEventListener('focus', (e) => /** @type {HTMLInputElement} */ (e.target).select());
  };
  const shortHTML = (status) => `
    <div class="shortcode"><b id="short-code">${esc(code)}</b><button class="btn primary" id="copy-short">공유 코드 복사</button></div>
    <p class="muted share-st" id="share-st" role="status">${status}</p>
    <p class="muted" style="font-size:13.5px;margin:4px 0 0">모둠원은 모둠 분석에 이 코드(또는 학번만)를 넣으면 내 결과를 불러올 수 있어요. 보고서를 고치면 다시 열 때 저절로 새로 올라가요.</p>
    ${longHTML(long, true)}`;
  const bindShort = () => {
    $('#copy-short', box)?.addEventListener('click', async () => toast((await copyText(code)) ? `공유 코드 ${code}를 복사했어요.` : '복사가 막혔어요. 코드를 직접 적어 주세요.'));
    bindLong();
  };
  if (!who.sid || !who.name) {
    box.innerHTML = `<p class="muted">처음 화면에 학번과 이름을 적으면 '학번 이름'이 공유 코드가 돼요. 지금은 긴 코드를 쓰세요.</p>${longHTML(long, false)}`;
    bindLong();
    return;
  }
  box.innerHTML = shortHTML('공유 저장소를 찾는 중이에요…');
  bindShort();
  backend(ctx.S().classCode).then(async (b) => {
    if (!box.isConnected) return;
    if (!b || b.kind === 'needClass') {
      box.innerHTML = `<p class="muted">${b ? '처음 화면에 수업 코드를 넣으면 공유 코드 <b>' + esc(code) + '</b>로 모둠원과 나눌 수 있어요.' : '이 주소에는 공유 저장소가 없어서 긴 코드를 써요. 복사해 과제 게시판에 붙이거나 모둠원에게 보내세요.'} 모둠 분석에 넣으면 결과를 한눈에 비교할 수 있어요.</p>${longHTML(long, false)}`;
      bindLong();
      return;
    }
    const thumb = await ensureThumb(share.c); // 아이디어 스케치의 작은 그림도 함께(모둠원이 모둠 활동에서 봐요)
    if (!box.isConnected) return;
    if (thumb) share = { ...share, sk: thumb };
    const pc = share.c, sig = shareSig(share);
    const rec = ctx.S().shares?.[pc];
    const st = () => $('#share-st', box);
    if (rec && rec.sig === sig && rec.code === code) { const el = st(); if (el) el.textContent = `${stampLabel(rec.at)}에 올려 두었어요.`; return; }
    const el0 = st(); if (el0) el0.textContent = rec ? '고친 내용을 다시 올리는 중이에요…' : '보고서를 올리는 중이에요…';
    const res = await upload(b, share, who);
    if (!box.isConnected) return;
    const el = st();
    if (res.error) {
      if (el) el.innerHTML = `${esc(res.message || '올리지 못했어요.')} <button class="link" id="share-retry">다시 올리기</button>`;
      $('#share-retry', box)?.addEventListener('click', () => mountShare(root, ctx, share));
      return;
    }
    ctx.set({ shares: { ...ctx.S().shares, [pc]: { code, at: res.at || Date.now(), sig } } }, { render: false });
    if (el) el.textContent = `${stampLabel(res.at || Date.now())}에 올렸어요.`;
  });
}
