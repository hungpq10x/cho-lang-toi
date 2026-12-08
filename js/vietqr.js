// Dùng chung cho app và trang thanh toán của khách: ảnh QR, link mở thẳng app ngân hàng.
// Thông tin chuyển khoản: { bin, code, account, name, amount, note }
const VietQR = (() => {
  const enc = encodeURIComponent;
  const plus = v => enc(v).replace(/%20/g, '+');

  // Dùng thẳng .svg: link .png chỉ chuyển hướng sang .svg và không cho phép tải bằng script.
  function imageUrl(p) {
    const params = [['amount', p.amount], ['addInfo', p.note], ['accountName', p.name]]
      .map(([k, v]) => `${k}=${enc(v)}`).join('&');
    return `https://img.vietqr.io/image/${p.bin}-${enc(p.account)}-compact2.svg?${params}`;
  }

  // Vẽ ảnh QR (SVG) ra PNG để gửi qua Zalo hoặc lưu vào máy.
  async function toPng(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Không tải được mã QR (' + res.status + ')');
    const svgUrl = URL.createObjectURL(new Blob([await res.text()], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = svgUrl;
      await img.decode();
      const scale = 1080 / (img.naturalWidth || 540);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((img.naturalWidth || 540) * scale);
      canvas.height = Math.round((img.naturalHeight || 640) * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }

  // Link mở app ngân hàng của khách, điền sẵn tài khoản, số tiền, nội dung.
  // Theo https://www.vietqr.io/danh-sach-api/deeplink-app-ngan-hang/ : giữ nguyên "@" trong ba và giá trị url.
  function appLink(appId, p, returnUrl) {
    return `https://dl.vietqr.io/pay?app=${enc(appId)}&am=${p.amount}&tn=${plus(p.note)}`
      + `&ba=${enc(p.account)}@${p.code}&bn=${plus(p.name)}&url=${returnUrl}`;
  }

  // Danh sách app ngân hàng hỗ trợ, xếp theo lượt dùng. Lấy từ VietQR, lỗi mạng thì dùng danh sách dự phòng.
  // Chỉ vài app nhận điền sẵn số tiền (autofill); các app khác chỉ mở được app.
  const AUTOFILL = ['icb', 'bidv', 'mb', 'acb', 'ocb'];
  const FALLBACK = [
    ['icb', 'VietinBank iPay'], ['bidv', 'BIDV SmartBanking'], ['mb', 'MB Bank'], ['vcb', 'VCB Digibank'],
    ['vba', 'Agribank Plus'], ['tcb', 'Techcombank Mobile'], ['acb', 'ACB ONE'], ['vpb', 'VPBank NEO'],
    ['tpb', 'TPBank Mobile'], ['ocb', 'OCB OMNI'], ['shb', 'SHB SAHA'], ['lpb', 'LPBank'],
    ['hdb', 'HDBank'], ['vib-2', 'MyVIB'], ['seab', 'SeAMobile'], ['cake', 'CAKE'], ['timo', 'Timo'],
  ];

  async function bankApps(platform) {
    try {
      const res = await fetch(`https://api.vietqr.io/v2/${platform}-app-deeplinks`);
      const apps = (await res.json()).apps;
      if (Array.isArray(apps) && apps.length) return apps;
    } catch (e) {
      console.warn('Không tải được danh sách app ngân hàng, dùng danh sách dự phòng', e);
    }
    return FALLBACK.map(([appId, appName]) => ({
      appId, appName, autofill: AUTOFILL.includes(appId) ? 1 : 0,
      deeplink: `https://dl.vietqr.io/pay?app=${appId}`,
      appLogo: `https://cdn.vietqr.io/bank-app-icon/${appId}-${platform}.webp`,
    }));
  }

  return { imageUrl, toPng, appLink, bankApps };
})();
