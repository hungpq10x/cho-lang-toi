// Trang thanh toán cho khách: mở app ngân hàng điền sẵn, lưu ảnh QR, hoặc copy thông tin.
(() => {
  const $ = sel => document.querySelector(sel);
  const q = new URLSearchParams(location.search);
  const pay = {
    bin: q.get('b'), code: q.get('c'), account: q.get('a'), name: q.get('n') || '',
    amount: parseInt(q.get('m'), 10), note: q.get('t') || '',
  };
  const shop = q.get('s') || 'Chợ Làng Tôi';
  const order = q.get('o') || '';
  const bankName = q.get('k') || '';
  const money = n => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast('Đã copy: ' + text);
  }

  const valid = /^\d{6}$/.test(pay.bin) && /^[a-z0-9-]+$/.test(pay.code || '') && /^\d{6,19}$/.test(pay.account || '') && pay.amount > 0;
  if (!valid) {
    $('#invalid').classList.remove('hidden');
    return;
  }

  document.title = `Thanh toán ${order} – ${shop}`;
  $('#shop').textContent = shop;
  $('#order-label').textContent = order ? `Đơn ${order}` : 'Số tiền cần thanh toán';
  $('#amount').textContent = money(pay.amount);
  $('#receiver').textContent = `Người nhận: ${pay.name} · ${bankName}`;
  $('#bank').textContent = bankName;
  $('#acc').textContent = pay.account;
  $('#name').textContent = pay.name;
  $('#amt').textContent = money(pay.amount);
  $('#note').textContent = pay.note;
  const qrSrc = VietQR.imageUrl(pay);
  $('#qr').src = qrSrc;
  $('#pay').classList.remove('hidden');

  const copyValue = { acc: pay.account, amt: String(pay.amount), note: pay.note };
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copy(copyValue[b.dataset.copy])));

  // Lưu ảnh QR vào máy. Trả về true nếu đã lưu (hoặc đã mở bảng chia sẻ có mục "Lưu ảnh").
  async function saveQr() {
    try {
      const blob = await VietQR.toPng(qrSrc);
      const file = new File([blob], `QR-${order || 'thanh-toan'}.png`, { type: 'image/png' });
      // Trên điện thoại, nút chia sẻ có mục "Lưu ảnh"; trên máy tính thì tải file về.
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return true;
      }
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Đã lưu ảnh QR');
      return true;
    } catch (e) {
      if (e.name !== 'AbortError') toast('Không lưu được, hãy nhấn giữ vào ảnh QR bên dưới để lưu');
      return false;
    }
  }
  $('#save-qr').addEventListener('click', saveQr);

  // Máy tính không mở được app ngân hàng: đưa mã QR lên trước để quét bằng điện thoại.
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  if (!isPhone) {
    $('#apps-card').classList.add('hidden');
    $('#qr-heading').textContent = 'Quét mã QR bằng app ngân hàng trên điện thoại';
    $('#qr-hint').textContent = 'Mở app ngân hàng, chọn Quét QR và hướng vào mã dưới đây.';
    $('#manual-heading').textContent = 'Hoặc chuyển khoản thủ công';
    return;
  }

  const platform = /iPhone|iPad|iPod|Mac/i.test(navigator.userAgent) ? 'ios' : 'android';
  const returnUrl = location.origin + location.pathname;
  const SHOW_OTHER = 8;
  const appName = a => String(a.appName || a.appId).replace(/[‪-‮]/g, '');
  const tile = (a, href, extra) => `<a class="app${extra ? ' hidden extra' : ''}" href="${esc(href)}" rel="noopener" data-app="${esc(a.appId)}">
      <img src="${esc(a.appLogo)}" alt="" width="48" height="48" loading="lazy">
      <span>${esc(appName(a))}</span>
    </a>`;

  // Hộp hướng dẫn 2 bước cho app không điền sẵn.
  const dialog = $('#steps-dialog');
  const stepOpen = $('#step-open');
  dialog.addEventListener('click', e => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
  $('#step-save').addEventListener('click', async () => {
    if (await saveQr()) {
      $('#step-save').classList.remove('btn-primary');
      stepOpen.classList.add('btn-primary');
    }
  });
  function showSteps(a) {
    $('#steps-logo').src = a.appLogo;
    $('#steps-title').textContent = `Chuyển khoản bằng ${appName(a)}`;
    stepOpen.textContent = `2. Mở app ${appName(a)}`;
    stepOpen.href = a.deeplink || `https://dl.vietqr.io/pay?app=${encodeURIComponent(a.appId)}`;
    $('#step-save').classList.add('btn-primary');
    stepOpen.classList.remove('btn-primary');
    dialog.showModal();
  }

  VietQR.bankApps(platform).then(apps => {
    const auto = apps.filter(a => a.autofill);
    // Đưa các ngân hàng nhiều người dùng lên đầu, phần còn lại giữ thứ tự của VietQR.
    const POPULAR = ['vcb', 'tcb', 'vba', 'tpb', 'vpb', 'stb', 'vib-2', 'hdb'];
    const rank = a => { const i = POPULAR.indexOf(a.appId); return i < 0 ? POPULAR.length : i; };
    const other = apps.filter(a => !a.autofill).map((a, i) => [a, i])
      .sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([a]) => a);
    $('#apps-auto').innerHTML = auto.map(a => tile(a, VietQR.appLink(a.appId, pay, returnUrl))).join('');
    $('#apps-other').innerHTML = other.map((a, i) => tile(a, a.deeplink || '#', i >= SHOW_OTHER)).join('');
    $('#group-auto').classList.toggle('hidden', !auto.length);
    $('#group-other').classList.toggle('hidden', !other.length);

    $('#apps-other').addEventListener('click', e => {
      const link = e.target.closest('.app');
      if (!link) return;
      e.preventDefault();
      showSteps(other.find(a => a.appId === link.dataset.app));
    });

    if (other.length > SHOW_OTHER) {
      const more = $('#more-apps');
      more.classList.remove('hidden');
      more.addEventListener('click', () => {
        document.querySelectorAll('.app.extra').forEach(a => a.classList.remove('hidden'));
        more.classList.add('hidden');
      });
    }
  });
})();
