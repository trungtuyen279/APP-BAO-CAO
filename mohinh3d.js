/* MÔ HÌNH 3D TIẾN ĐỘ — app BÁO CÁO CÔNG VIỆC BCH (LICOGI13FC)
   WebGL thuần, không dùng thư viện ngoài. Chỉ tải khi dự án có mô hình (mh3d/<MA_DA>.json).
   MH3D.mo(khung, moHinh, tinhTrang, {khiChon, homNay}) → {che(mode, nhom), khoi([id…]), datTT(tt), datMEP(map), hien({truc,tang,ngay,haTang}), denNgay('yyyy-mm-dd'|null), tuDo(bool), mien(), goc(), thongKe(), huy()}
   moHinh  : {hTang, hTum, cao?:[cao độ sàn từng tầng, dm], blocks:[{id, ten?, pk, n, bb, cols, walls, core, ham?:sâu hầm, vach?, tu?, den?}], ho?:[x1,y1,x2,y2,sâu], lap?:[[x1,y1,x2,y2]], nen?, nhin?, truc:{x:[[tên,x]], y:[[tên,y,a,b]]},
              haTang:{khu, duong, via, rao, cong, nha, net}}                                   (đơn vị dm)
   tinhTrang: {tho:{<block>:{<tầng>:[mức 0|1|2, ngày xong, ngày KH]}}, ht:{<block>:{<nhóm>:{<tầng>: tỷ lệ 0..1}}}}  — tầng: 1…n, 'Tum', 'Mai'; khối tầng hầm (ham): 'Mong' (đào đất + móng), 'Ham' (nền hầm), '1' (cột vách hầm + sàn ±0.00) */
(function(G){
  'use strict';
  var MAU = { xong:[0.56,0.61,0.68,1], moi:[0.96,0.76,0.12,1], dang:[0.93,0.45,0.13,1], dangMo:[0.93,0.45,0.13,0.30], kh:[0.49,0.69,0.90,1], chua:[0.55,0.60,0.68,0.13], nen:[0.80,0.82,0.85,1],
              tXong:[0.18,0.62,0.36,1], tDang:[0.96,0.62,0.10,1], dat:[0.86,0.88,0.84,1], khu:[0.91,0.91,0.89,1], duong:[0.40,0.42,0.46,1], via:[0.72,0.80,0.66,1],
              rao:[0.35,0.38,0.44,1], day:[0.74,0.68,0.57,1], taluy:[0.66,0.60,0.50,1], cong:[0.78,0.06,0.18,1], nha:[0.93,0.90,0.80,1], net:[0.60,0.62,0.66,1], truc:[0.78,0.06,0.18,1] };
  function hop(V, I, x1, y1, z1, x2, y2, z2){           // 1 hộp = 8 đỉnh, 10 tam giác (bỏ đáy)
    var b = V.length / 3;
    V.push(x1,y1,z1, x2,y1,z1, x2,y2,z1, x1,y2,z1, x1,y1,z2, x2,y1,z2, x2,y2,z2, x1,y2,z2);
    I.push(b+4,b+5,b+6, b+4,b+6,b+7, b,b+1,b+5, b,b+5,b+4, b+1,b+2,b+6, b+1,b+6,b+5, b+2,b+3,b+7, b+2,b+7,b+6, b+3,b,b+4, b+3,b+4,b+7);
  }
  function hopXien(V, I, x1, y1, x2, y2, day, z1, z2){   // hộp dọc theo một đoạn bất kỳ (hàng rào, cổng)
    var dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * day / 2, ny = dx / l * day / 2, b = V.length / 3;
    V.push(x1-nx,y1-ny,z1, x2-nx,y2-ny,z1, x2+nx,y2+ny,z1, x1+nx,y1+ny,z1, x1-nx,y1-ny,z2, x2-nx,y2-ny,z2, x2+nx,y2+ny,z2, x1+nx,y1+ny,z2);
    I.push(b+4,b+5,b+6, b+4,b+6,b+7, b,b+1,b+5, b,b+5,b+4, b+1,b+2,b+6, b+1,b+6,b+5, b+2,b+3,b+7, b+2,b+7,b+6, b+3,b,b+4, b+3,b+4,b+7);
  }
  function mat(V, I, ds, z){ var b = V.length / 3, i; for (i = 0; i < ds.length; i++) V.push(ds[i][0], ds[i][1], z); for (i = 1; i < ds.length - 1; i++) I.push(b, b + i, b + i + 1); }   // đa giác lồi nằm ngang
  function mNhan(a, b){ var o = new Float32Array(16), i, j, k; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++){ var s = 0; for (k = 0; k < 4; k++) s += a[k*4+j] * b[i*4+k]; o[i*4+j] = s; } return o; }
  function mPhoi(fov, ti, gan, xa){ var f = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = f / ti; o[5] = f; o[10] = (xa + gan) / (gan - xa); o[11] = -1; o[14] = 2 * xa * gan / (gan - xa); return o; }
  function mNhin(e, t){ var zx = e[0]-t[0], zy = e[1]-t[1], zz = e[2]-t[2], l = Math.hypot(zx,zy,zz); zx/=l; zy/=l; zz/=l;
    var xx = -zy, xy = zx, xz = 0; l = Math.hypot(xx,xy) || 1; xx/=l; xy/=l;                 // trục Z hướng lên
    var yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    return new Float32Array([xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0, -(xx*e[0]+xy*e[1]+xz*e[2]), -(yx*e[0]+yy*e[1]+yz*e[2]), -(zx*e[0]+zy*e[1]+zz*e[2]), 1]); }
  function soCD(z){ var v = z / 10; return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(2).replace('.', ','); }
  function ngayNgan(s){ return s ? s.slice(8, 10) + '/' + s.slice(5, 7) : ''; }
  function catHop(g, d, b){                               // tia g + t·d cắt hộp [x1,y1,z1,x2,y2,z2] → t vào (hoặc -1)
    var t0 = 0, t1 = 1e9, k; for (k = 0; k < 3; k++){ var lo = b[k], hi = b[k + 3];
      if (Math.abs(d[k]) < 1e-9){ if (g[k] < lo || g[k] > hi) return -1; }
      else { var a = (lo - g[k]) / d[k], c = (hi - g[k]) / d[k]; if (a > c){ var tmp = a; a = c; c = tmp; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return -1; } }
    return t0; }

  function mo(khung, M, TT, tc){
    tc = tc || {};
    var cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y';
    khung.style.position = 'relative'; khung.appendChild(cv);
    var nhan = document.createElement('div'); nhan.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'; khung.appendChild(nhan);
    var gl = cv.getContext('webgl', {antialias:true, alpha:false}) || cv.getContext('experimental-webgl');
    if (!gl){ khung.innerHTML = '<div style="padding:24px;text-align:center;color:#6B7280">Máy này không hỗ trợ đồ hoạ 3D (WebGL).</div>'; return null; }
    var dao = gl.getExtension('OES_standard_derivatives');
    function sh(t, s){ var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pg = gl.createProgram();
    gl.attachShader(pg, sh(gl.VERTEX_SHADER, 'attribute vec3 p;uniform mat4 m;varying vec3 w;void main(){w=p;gl_Position=m*vec4(p,1.0);}'));
    gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, (dao ? '#extension GL_OES_standard_derivatives : enable\n' : '') + 'precision mediump float;uniform vec4 c;uniform vec4 k;uniform vec4 l1;uniform vec4 l2;uniform float f;varying vec3 w;void main(){float s=1.0;if(f>0.5&&w.z<0.0&&w.z>-7.0&&w.x>k.x&&w.y>k.y&&w.x<k.z&&w.y<k.w&&!(w.x>l1.x&&w.y>l1.y&&w.x<l1.z&&w.y<l1.w)&&!(w.x>l2.x&&w.y>l2.y&&w.x<l2.z&&w.y<l2.w))discard;if(f<0.5){' +
      (dao ? 'vec3 n=normalize(cross(dFdx(w),dFdy(w)));s=abs(n.z)*1.0+abs(n.x)*0.80+abs(n.y)*0.62;' : 's=0.85;') + '}gl_FragColor=vec4(c.rgb*s,c.a);}'));
    gl.linkProgram(pg); gl.useProgram(pg);
    var uM = gl.getUniformLocation(pg, 'm'), uC = gl.getUniformLocation(pg, 'c'), uF = gl.getUniformLocation(pg, 'f'), uK = gl.getUniformLocation(pg, 'k'), aP = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(aP);

    var MEPTT = {}, MEPM = {1:[0.96,0.62,0.10,1], 2:[0.18,0.62,0.36,1], 4:[0.56,0.82,0.62,1], 5:[0.25,0.55,0.92,1]};
    function mepCua(o, i){ var b = MEPTT[o.id]; return b ? b[String(i)] || null : null; }
    var CHUA = M.moChua ? [MAU.chua[0], MAU.chua[1], MAU.chua[2], M.moChua] : MAU.chua;       // độ đậm bóng mờ phần chưa làm
    var H = M.hTang, HT = M.hTum || H, DS = 2;                  // DS: dày sàn (dm)
    var B = M.blocks.map(function(b){ var z = [0, 0], i; for (i = 2; i <= b.n + 1; i++) z[i] = (M.cao && M.cao[i - 1] != null) ? M.cao[i - 1] : (i - 1) * H; z[b.n + 2] = z[b.n + 1] + HT; if (b.ham) z[0] = -b.ham;
      var i0 = b.tu != null ? b.tu : 1;                        // i0…iN: các phần tử của khối; iS: phần tử đầu tiên lấy tình trạng từ danh mục
      return {b:b, id:b.id, n:b.n, z:z, pt:[], tg:[], st:[], bufT:null, bufW:null, i0:i0, iN:b.den != null ? b.den : b.n + 2, iS:b.ham ? 0 : Math.max(2, i0), dat:null}; });   // z[i] = cao độ mặt sàn "tầng i" (z[1] = 0)
    function tenTang(b, i){ return i === 0 ? 'Ham' : i <= b.n ? String(i) : (i === b.n + 1 ? 'Tum' : 'Mai'); }
    function tenHien(b, i){ return i === 0 ? 'Nền hầm' : i <= b.n ? (b.ham ? 'Sàn T' : 'T') + i : (i === b.n + 1 ? 'Mái' : 'Tum'); }
    function nap(V, I){ var v = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(V), gl.STATIC_DRAW);
      var x = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); return {v:v, x:x}; }

    function dungTho(o){                                         // kết cấu: cột dưới sàn + sàn của "tầng i" (i = 1…n+2)
      var b = o.b, V = [], I = [], k, i, c = b.cols, bb = b.bb;
      for (i = o.i0; i <= o.iN; i++){
        var d0 = I.length, z = o.z[i], zd = o.z[i - 1] || 0;
        if (i === 0){ hop(V, I, bb[0], bb[1], z - 5, bb[2], bb[3], z); o.pt[0] = {d:d0, n:I.length - d0, hop:[bb[0], bb[1], z - 5, bb[2], bb[3], z]}; continue; }   // nền tầng hầm
        if (i <= b.n + 1){
          if (i > 1 || b.ham) for (k = 0; k < c.length; k += 4) hop(V, I, c[k], c[k+1], zd, c[k+2], c[k+3], z - DS);
          if (b.ham && b.vach) for (k = 0; k < b.vach.length; k += 4) hop(V, I, b.vach[k], b.vach[k+1], zd, b.vach[k+2], b.vach[k+3], z - DS);
          var dS = I.length; hop(V, I, bb[0] - 3, bb[1] - 3, z - DS, bb[2] + 3, bb[3] + 3, z);
          if (b.lanCan) for (k = 0; k < b.lanCan.length; k += 4) hop(V, I, b.lanCan[k], b.lanCan[k+1], z, b.lanCan[k+2], b.lanCan[k+3], z + 10);   // lan can sàn (nhà xe)
        } else {                                                 // tum: khung nhỏ trên lõi thang
          (b.core.length ? b.core : [[(bb[0]+bb[2])/2 - 30, (bb[1]+bb[3])/2 - 20, (bb[0]+bb[2])/2 + 30, (bb[1]+bb[3])/2 + 20]]).forEach(function(r){
            hop(V, I, r[0], r[1], zd, r[0] + 3, r[1] + 3, z - DS); hop(V, I, r[2] - 3, r[1], zd, r[2], r[1] + 3, z - DS);
            hop(V, I, r[0], r[3] - 3, zd, r[0] + 3, r[3], z - DS); hop(V, I, r[2] - 3, r[3] - 3, zd, r[2], r[3], z - DS);
            hop(V, I, r[0] - 3, r[1] - 3, z - DS, r[2] + 3, r[3] + 3, z); });
        }
        o.pt[i] = {d:d0, n:I.length - d0, hop:[bb[0], bb[1], (i > 1 || b.ham) ? zd : -DS, bb[2], bb[3], z]};
        if (b.ham && i === 1){ o.cotHam = {d:d0, n:dS - d0}; o.sanHam = {d:dS, n:I.length - dS}; }     // sàn ±0.00 đang thi công: cột vách đặc, sàn mờ để còn thấy nền hầm
      }
      if (b.ham){ var dd = I.length; hop(V, I, bb[0], bb[1], -(M.ho ? M.ho[4] : b.ham + 5), bb[2], bb[3], -3); o.dat = {d:dd, n:I.length - dd}; }   // khối đất: zone chưa đào
      o.bufT = nap(V, I);
    }
    function dungTuong(o){                                       // hoàn thiện: tường tầng i đứng trên sàn i (i = 1…n)
      var b = o.b, V = [], I = [], k, i, w = b.walls;
      for (i = 1; i <= b.n; i++){ var d0 = I.length, z = o.z[i];
        for (k = 0; k < w.length; k += 4) hop(V, I, w[k], w[k+1], z, w[k+2], w[k+3], o.z[i + 1] - DS);
        o.tg[i] = {d:d0, n:I.length - d0}; }
      o.bufW = nap(V, I);
    }
    B.forEach(dungTho);

    /* nền + hạ tầng: đường, vỉa hè, khu đất, hàng rào, cổng, nhà bảo vệ, nét đường nội bộ, trục */
    var HTg = M.haTang || null, nen = {V:[], I:[], pt:[]}, netBuf = null, netN = 0, trucBuf = null, trucN = 0;
    function phan(mau, phang, lam){ var d0 = nen.I.length; lam(); nen.pt.push({d:d0, n:nen.I.length - d0, c:mau, f:phang, ht:nen.pt.length > 0}); }
    phan(MAU.dat, 1, function(){ var r = M.nen || (HTg ? [-1000, -960, 1000, 1080] : [-700, -760, 700, 760]); mat(nen.V, nen.I, [[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]], -6); });
    if (HTg){
      var mh = HTg.mau || {};                                   // màu riêng của dự án (đường, sân lát, cỏ, nước, vạch làn)
      phan(MAU.via, 1, function(){ HTg.via.forEach(function(q){ mat(nen.V, nen.I, q, -5); }); });
      phan(mh.duong || MAU.duong, 1, function(){ HTg.duong.forEach(function(q){ mat(nen.V, nen.I, q, -4); }); });
      if (HTg.nuoc) phan(mh.nuoc || [0.24,0.56,0.86,1], 1, function(){ HTg.nuoc.forEach(function(q){ mat(nen.V, nen.I, q, -4); }); });
      phan(MAU.khu, 1, function(){ mat(nen.V, nen.I, HTg.khu, -3); });
      if (HTg.lat) phan(mh.lat || MAU.khu, 1, function(){ HTg.lat.forEach(function(q){ mat(nen.V, nen.I, q, -3); }); });
      if (HTg.co) phan(mh.co || MAU.via, 1, function(){ HTg.co.forEach(function(q){ mat(nen.V, nen.I, q, -2); }); });
      phan(MAU.rao, 0, function(){ HTg.rao.forEach(function(s){ hopXien(nen.V, nen.I, s[0], s[1], s[2], s[3], 2, -3, 20); }); });
      phan(MAU.cong, 0, function(){ HTg.cong.forEach(function(s){ hopXien(nen.V, nen.I, s[0], s[1], s[2], s[3], 2, -3, 14); }); });
      phan(MAU.nha, 0, function(){ HTg.nha.forEach(function(n){ var h = n.hop; hop(nen.V, nen.I, h[0], h[1], -3, h[2], h[3], n.cao); hop(nen.V, nen.I, h[0] - 4, h[1] - 4, n.cao, h[2] + 4, h[3] + 4, n.cao + 2); }); });
      var nv = []; for (var q = 0; q < HTg.net.length; q += 4) nv.push(HTg.net[q], HTg.net[q+1], -1, HTg.net[q+2], HTg.net[q+3], -1);
      netBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, netBuf); gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(nv), gl.STATIC_DRAW); netN = nv.length / 3;
    }
    if (M.ho){ var ho = M.ho;                                   // hố đào tầng hầm: đáy + taluy; nền phía trên bị khoét trong shader
      phan(MAU.day, 1, function(){ mat(nen.V, nen.I, [[ho[0],ho[1]],[ho[2],ho[1]],[ho[2],ho[3]],[ho[0],ho[3]]], -ho[4]); }); nen.pt[nen.pt.length - 1].ht = false;
      phan(MAU.taluy, 0, function(){ hop(nen.V, nen.I, ho[0] - 3, ho[1] - 3, -ho[4], ho[2] + 3, ho[1], -3); hop(nen.V, nen.I, ho[0] - 3, ho[3], -ho[4], ho[2] + 3, ho[3] + 3, -3);
        hop(nen.V, nen.I, ho[0] - 3, ho[1], -ho[4], ho[0], ho[3], -3); hop(nen.V, nen.I, ho[2], ho[1], -ho[4], ho[2] + 3, ho[3], -3); }); nen.pt[nen.pt.length - 1].ht = false;
      phan(MAU.khu, 0, function(){ (M.lap || []).forEach(function(q){ hop(nen.V, nen.I, q[0], q[1], -ho[4], q[2], q[3], -7); }); }); nen.pt[nen.pt.length - 1].ht = false;   // phần không đào trong khung hố: khối đất, mặt trên vẫn là nền/cảnh quan
      gl.uniform4f(uK, ho[0], ho[1], ho[2], ho[3]); var lp = M.lap || [];
      ['l1', 'l2'].forEach(function(n, i){ var q = lp[i] || [1, 1, 0, 0]; gl.uniform4f(gl.getUniformLocation(pg, n), q[0], q[1], q[2], q[3]); }); } else gl.uniform4f(uK, 1, 1, 0, 0);
    var bufNen = nap(nen.V, nen.I);
    var TR = M.truc || null, trucNhan = [], CA = [1e9, 1e9, -1e9, -1e9];                      // CA: bao của cả công trình
    M.blocks.forEach(function(b){ CA[0] = Math.min(CA[0], b.bb[0]); CA[1] = Math.min(CA[1], b.bb[1]); CA[2] = Math.max(CA[2], b.bb[2]); CA[3] = Math.max(CA[3], b.bb[3]); });
    if (TR){ var tv = [], xGiua = 0; M.blocks.forEach(function(b){ if (b.bb[0] > CA[0] + 50) xGiua = xGiua ? Math.min(xGiua, b.bb[0]) : b.bb[0]; });
      TR.x.forEach(function(t){ tv.push(t[1], CA[1] - 45, 1, t[1], CA[3] + 30, 1); trucNhan.push({ten:t[0], x:t[1], y:null}); });
      TR.y.forEach(function(t){ var a = t[2] === 1 ? xGiua : CA[0] - 45, b = (t[3] === 1) ? xGiua : CA[2] + 30; tv.push(a, t[1], 1, b, t[1], 1);
        trucNhan.push({ten:t[0], x:null, y:t[1], trai:t[2] !== 1, phai:t[3] !== 1}); });
      trucBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, trucBuf); gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(tv), gl.STATIC_DRAW); trucN = tv.length / 3; }

    var NH = M.nhin || {}, S = {che:'tho', nhom:null, khoi:null, yaw:NH.yaw != null ? NH.yaw : -0.62, pitch:NH.pitch || 0.52, xa:NH.xa || 2500, tam:[0, 0, NH.z != null ? NH.z : 200], ban:true, truc:true, tang:false, ngay:false, haTang:true, den:null, tuDo:false};
    S.tam0 = S.tam.slice(); S.xa0 = S.xa;
    var HOM = tc.homNay || new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    function an(o){ return S.khoi && S.khoi.indexOf(o.id) < 0; }
    function duLieu(o, i){ var t = TT && TT.tho && TT.tho[o.id] && TT.tho[o.id][tenTang(o.b, i)]; return t || [0, '', '']; }
    function treTang(o, i){ var d = duLieu(o, i); return !!(d[2] && d[2] < (S.den || HOM)); }     // tầng đang thi công đã quá ngày KH đổ (theo ngày đang xem)
    /* trạng thái từng tầng: 0 chưa · 1 đang thi công · 2 đã đổ · 3 đổ theo kế hoạch (khi kéo thanh tiến độ sang tương lai) */
    function tinhTT(){ B.forEach(function(o){ var i, st = o.st, D = S.den; if (o.i0 === 1) st[1] = 2;
      for (i = o.iS; i <= o.iN; i++){ var d = duLieu(o, i);
        if (!D) st[i] = d[0];
        else if (d[1] && d[1] <= D) st[i] = 2;
        else if (d[0] === 2 && !d[1] && D >= HOM) st[i] = 2;
        else if (D > HOM && d[0] !== 2 && d[2] && d[2] <= D) st[i] = 3;
        else st[i] = 0; }
      if (D){ for (i = o.iS; i <= o.iN; i++) if (st[i] === 0){ if (i === o.i0 ? (duLieu(o, i)[0] === 1 && D >= HOM) : st[i - 1] >= 2) st[i] = 1; break; } }
      var mg = o.b.ham && TT && TT.tho && TT.tho[o.id] && TT.tho[o.id].Mong;                              // zone hầm chưa đào đất/móng → còn là khối đất
      o.chuaDao = !!(mg && st[0] === 0 && st[1] === 0 && !(mg[0] === 2 && (!D || !mg[1] || mg[1] <= D))); }); }
    function ttHT(o, i){ var g = TT && TT.ht && TT.ht[o.id] && TT.ht[o.id][S.nhom]; var v = g ? g[tenTang(o.b, i)] : 0; return v || 0; }
    function tangMoi(o){ var m = -1, i; for (i = o.iS; i <= o.iN; i++) if (o.st[i] === 2) m = i; return m; }
    function baoKhoi(){ if (!S.khoi) return CA; var r = [1e9, 1e9, -1e9, -1e9]; B.forEach(function(o){ if (an(o)) return; var b = o.b.bb; r[0] = Math.min(r[0], b[0]); r[1] = Math.min(r[1], b[1]); r[2] = Math.max(r[2], b[2]); r[3] = Math.max(r[3], b[3]); }); return r; }
    tinhTT();

    function ve(boNhan){
      S.ban = false;
      var ad = 0.5 + 0.5 * Math.sin((S.pha || 0) * 6.2832), DO = [0.80 + 0.20 * ad, 0.10 + 0.62 * ad, 0.12 + 0.55 * ad, 1];      // ME chậm bàn giao: nhấp nháy đỏ ↔ hồng sáng
      var DANG = MAU.dang, TRE = [0.86 + 0.14 * ad, 0.12 + 0.50 * ad, 0.10 + 0.40 * ad, 1];   // đang thi công đúng KH: cam đứng yên · CHẬM so KH đổ: nhấp nháy đỏ ↔ sáng
      var r = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * r), Hc = Math.round(cv.clientHeight * r);
      if (!W || !Hc) return;
      if (cv.width !== W || cv.height !== Hc){ cv.width = W; cv.height = Hc; }
      var heSo = Math.max(1, 0.95 / (W / Hc)); S.xaT = S.xa * heSo;                       // màn dọc: lùi máy quay để thấy đủ công trình
      gl.viewport(0, 0, W, Hc); gl.clearColor(0.965, 0.969, 0.976, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      var cp = Math.cos(S.pitch), mt = [S.tam[0] + S.xaT * cp * Math.sin(S.yaw), S.tam[1] - S.xaT * cp * Math.cos(S.yaw), S.tam[2] + S.xaT * Math.sin(S.pitch)];
      var m = mNhan(mPhoi(0.6, W / Hc, 20, 14000), mNhin(mt, S.tam)); S.m = m; S.mat = mt; gl.uniformMatrix4fv(uM, false, m);
      function buf(b){ gl.bindBuffer(gl.ARRAY_BUFFER, b.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.x); gl.vertexAttribPointer(aP, 3, gl.SHORT, false, 0, 0); }
      function mang(p, c){ gl.uniform4fv(uC, c); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, p.d * 2); }
      gl.disable(gl.BLEND); gl.depthMask(true); buf(bufNen);
      nen.pt.forEach(function(p){ if (p.ht && !S.haTang) return; gl.uniform1f(uF, p.f); mang(p, p.c); });
      gl.uniform1f(uF, 1);
      if (netBuf && S.haTang){ gl.bindBuffer(gl.ARRAY_BUFFER, netBuf); gl.vertexAttribPointer(aP, 3, gl.SHORT, false, 0, 0); gl.uniform4fv(uC, (HTg.mau && HTg.mau.net) || MAU.net); gl.drawArrays(gl.LINES, 0, netN); }
      if (trucBuf && S.truc){ gl.bindBuffer(gl.ARRAY_BUFFER, trucBuf); gl.vertexAttribPointer(aP, 3, gl.SHORT, false, 0, 0); gl.uniform4fv(uC, MAU.truc); gl.drawArrays(gl.LINES, 0, trucN); }
      gl.uniform1f(uF, 0);
      var mo_ = [], i;
      B.forEach(function(o){ if (an(o)) return; buf(o.bufT); var moi = tangMoi(o);
        if (o.chuaDao) mang(o.dat, MAU.khu);
        for (i = o.i0; i <= o.iN; i++){ var t = o.st[i];
          if (t === 0){ if (!o.chuaDao) mo_.push([o, i]); continue; }
          if (o.b.ham && i === 1 && t === 1 && S.che === 'tho'){ mang(o.cotHam, treTang(o, i) ? TRE : DANG); mo_.push([o, -1]); continue; }
          mang(o.pt[i], S.che === 'tho' ? (t === 1 ? (treTang(o, i) ? TRE : DANG) : t === 3 ? MAU.kh : (i === moi ? MAU.moi : MAU.xong)) : (S.che === 'mep' && i >= 2 && (mepCua(o, i - 1) || [])[0] === 3 ? DO : MAU.nen)); }
        if (S.che === 'ht'){ if (!o.bufW) dungTuong(o); buf(o.bufW);
          for (i = 1; i <= o.n; i++){ var v = o.b.ham ? 0 : ttHT(o, i); if (v > 0) mang(o.tg[i], v >= 0.995 ? MAU.tXong : MAU.tDang); } }
        if (S.che === 'mep' && !o.b.ham){ if (!o.bufW) dungTuong(o); buf(o.bufW);                          // bàn giao XD ↔ ME: tô tường từng tầng theo tình trạng
          for (i = 1; i <= o.n; i++){ var cm = mepCua(o, i); if (cm && o.tg[i] && o.tg[i].n) mang(o.tg[i], cm[0] === 3 ? DO : (MEPM[cm[0]] || MAU.nen)); } } });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);      // tầng chưa làm: bóng mờ
      var cu = null; mo_.forEach(function(x){ if (cu !== x[0]){ cu = x[0]; buf(cu.bufT); } if (x[1] < 0) mang(cu.sanHam, MAU.dangMo); else mang(cu.pt[x[1]], CHUA); });
      gl.depthMask(true);
      if (!boNhan) veNhan(W / r, Hc / r);
    }
    function chieu(p, w, h){ var m = S.m, x = m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12], y = m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13], q = m[3]*p[0] + m[7]*p[1] + m[11]*p[2] + m[15];
      return q <= 0 ? null : [(x / q + 1) / 2 * w, (1 - y / q) / 2 * h]; }
    function biChe(p){                                            // điểm p có bị khối nhà (phần đã có kết cấu) che khỏi mắt không
      var d = [p[0] - S.mat[0], p[1] - S.mat[1], p[2] - S.mat[2]], kq = false;
      B.forEach(function(o){ if (kq || an(o)) return; var top = 1, i; for (i = Math.max(2, o.iS); i <= o.iN; i++) if (o.st[i] > 0) top = i; var bb = o.b.bb, t = catHop(S.mat, d, [bb[0], bb[1], 0, bb[2], bb[3], o.z[top]]); if (t >= 0 && t < 0.995) kq = true; });
      return kq; }
    function veNhan(w, h){ var s = '', bk = baoKhoi();
      function the(p, chu, kieu){ if (!p || p[0] < -30 || p[0] > w + 30 || p[1] < -20 || p[1] > h + 20) return; s += '<div style="position:absolute;left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px;' + kieu + '">' + chu + '</div>'; }
      B.forEach(function(o){ if (an(o) || o.b.khongNhan) return; var bb = o.b.bb;
        the(chieu([(bb[0]+bb[2])/2, (bb[1]+bb[3])/2, o.z[o.iN] + 12], w, h), o.b.ten || o.id, 'transform:translate(-50%,-100%);background:#fff;border:1px solid #C8102E;color:#C8102E;font:700 11px system-ui;padding:1px 6px;border-radius:9px;white-space:nowrap'); });
      var sGiu = s, sDang = ''; s = '';
      if (S.che === 'tho') B.forEach(function(o){ if (an(o) || o.b.khongNhan) return; var bb = o.b.bb, i;       // tầng đang thi công: thẻ nhấp nháy + ngày kế hoạch đổ BT
        for (i = o.iS; i <= o.iN; i++) if (o.st[i] === 1){ var d = duLieu(o, i), moc = S.den || HOM, tre = d[2] && d[2] < moc;
          the(chieu([(bb[0]+bb[2])/2, (bb[1]+bb[3])/2, o.z[i] + 4], w, h), '<b>' + tenHien(o.b, i) + '</b> · ' + (d[2] ? 'KH đổ ' + ngayNgan(d[2]) + (tre ? ' · CHẬM ' + Math.round((Date.parse(moc) - Date.parse(d[2])) / 864e5) + ' ngày' : '') : 'đang thi công'),
            'transform:translate(-50%,-50%);' + (tre ? 'animation:mh3dDo 1.1s ease-in-out infinite alternate;' : '') + 'background:' + (tre ? '#FEE2E2' : '#FFF4B8') + ';border:1.5px solid ' + (tre ? '#DC2626' : '#ED7321') + ';color:' + (tre ? '#B91C1C' : '#9A3412') + ';font:600 10.5px system-ui;padding:1px 6px;border-radius:6px;white-space:nowrap'); break; } });
      if (S.che === 'mep') B.forEach(function(o){ if (an(o) || o.b.khongNhan || o.b.ham) return; var bb = o.b.bb, i, xau = 0, tg = 0, soT = 0;   // block có tầng ME chậm: thẻ đỏ nhấp nháy ở tầng chậm nhất
        for (i = 1; i <= o.n; i++){ var cm = mepCua(o, i); if (cm && cm[0] === 3){ soT++; if ((cm[1] || 0) >= xau){ xau = cm[1] || 0; tg = i; } } }
        if (tg) the(chieu([(bb[0]+bb[2])/2, (bb[1]+bb[3])/2, (o.z[tg] + o.z[tg + 1]) / 2], w, h), '<b>T' + tg + '</b> · ME chậm ' + xau + ' ngày' + (soT > 1 ? ' (+' + (soT - 1) + ' tầng)' : ''),
          'transform:translate(-50%,-50%);animation:mh3dDo 1.1s ease-in-out infinite alternate;background:#FEE2E2;border:1.5px solid #DC2626;color:#B91C1C;font:600 10.5px system-ui;padding:1px 6px;border-radius:6px;white-space:nowrap'); });
      sDang = s; s = sGiu;                                        // thẻ 'đang thi công' vẽ sau cùng để nằm trên các nhãn khác
      if (HTg && S.haTang && !S.khoi) HTg.nha.forEach(function(n){ var hh = n.hop;
        the(chieu([(hh[0]+hh[2])/2, (hh[1]+hh[3])/2, n.cao + 10], w, h), n.ten, 'transform:translate(-50%,-100%);background:#374151;color:#fff;font:600 10px system-ui;padding:1px 5px;border-radius:4px;white-space:nowrap'); });
      if (TR && S.truc){                                                                                 // tên trục nằm ở đầu đường trục trên mặt bằng; bị nhà che thì ẩn
        var gx = S.mat[1] < (bk[1] + bk[3]) / 2 ? bk[1] - 42 : bk[3] + 42, trai = S.mat[0] < (bk[0] + bk[2]) / 2;
        trucNhan.forEach(function(t){ var p;
          if (t.x !== null){ if (t.x < bk[0] - 5 || t.x > bk[2] + 5) return; p = [t.x, gx, 1]; }
          else { if (t.y < bk[1] - 5 || t.y > bk[3] + 5) return; var ben = trai ? 0 : 1; if (ben === 0 && !t.trai) ben = 1; if (ben === 1 && !t.phai) ben = 0;
            p = [ben === 0 ? bk[0] - 42 : bk[2] + 42, t.y, 1]; }
          if (biChe(p)) return;
          the(chieu(p, w, h), t.ten, 'transform:translate(-50%,-50%);min-width:17px;height:17px;line-height:15px;text-align:center;background:#fff;border:1px solid #C8102E;color:#C8102E;font:600 9.5px system-ui;border-radius:9px;padding:0 2px;white-space:nowrap'); }); }
      if (S.tang || S.ngay){ var ds = [], gan = 1e9, xg = chieu([(bk[0] + bk[2]) / 2, (bk[1] + bk[3]) / 2, 0], w, h);   // thước tầng: cao độ và/hoặc ngày đổ BT
        if (S.khoi) B.forEach(function(o){ if (!an(o) && !o.b.khongNhan) ds.push(o); });
        else { var o1 = null, nMax = 0; B.forEach(function(o){ nMax = Math.max(nMax, o.iN); }); B.forEach(function(o){ if (o.iN < nMax) return; var d = Math.hypot((o.b.bb[0]+o.b.bb[2])/2 - S.mat[0], (o.b.bb[1]+o.b.bb[3])/2 - S.mat[1]); if (d < gan){ gan = d; o1 = o; } }); if (o1) ds.push(o1); }
        ds.forEach(function(o){ var bb = o.b.bb, c4 = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]], tot = null, xm = -1, ph = true;
          c4.forEach(function(c){ var p = chieu([c[0], c[1], o.z[o.n] / 2], w, h); if (!p) return; var lech = ds.length > 1 && xg ? Math.abs(p[0] - xg[0]) : p[0]; if (lech > xm){ xm = lech; tot = c; ph = ds.length > 1 && xg ? p[0] >= xg[0] : true; } });
          if (!tot) return; var truoc = -99, i;
          for (i = (M.ho && !o.b.ham) ? 0 : Math.min(1, o.i0); i <= o.iN; i++){ var zi = i === 0 ? -(M.ham || M.ho[4]) : o.z[i], pz = chieu([tot[0], tot[1], zi], w, h); if (!pz) continue; if (Math.abs(pz[1] - truoc) < 12 && i !== o.iN) continue; truoc = pz[1];
            var d = i >= o.iS ? duLieu(o, i) : [0, '', ''], chu = '<b>' + (i === 1 && !o.b.ham ? 'T1' : tenHien(o.b, i)) + '</b>' + (S.tang ? ' ' + soCD(zi) : '');
            if (S.ngay && i >= o.iS) chu += d[1] ? ' <span style="color:#15803D;font-weight:700">' + ngayNgan(d[1]) + '</span>' : d[2] ? ' <span style="color:#6B7280">KH ' + ngayNgan(d[2]) + '</span>' : '';
            if (ph) pz[0] = Math.min(pz[0], w - (S.tang && S.ngay ? 132 : 100)); else pz[0] = Math.max(pz[0], S.tang && S.ngay ? 132 : 100);
            the(pz, chu, (ph ? 'transform:translate(6px,-50%);border-left:2px solid #111827;' : 'transform:translate(calc(-100% - 6px),-50%);border-right:2px solid #111827;') + 'font:500 9.5px system-ui;color:#111827;background:rgba(255,255,255,.88);padding:0 4px;white-space:nowrap'); } }); }
      nhan.innerHTML = s + sDang; }
    function yeuCau(){ if (!S.ban){ S.ban = true; requestAnimationFrame(function(){ ve(); }); } }
    /* nhịp nhấp nháy: chỉ chạy khi có tầng CHẬM so ngày KH đổ (hoặc ME chậm), đang xem phần thô, khung đang nằm trong màn hình và trang đang mở (~12 hình/giây) */
    if (!document.getElementById('mh3d-css')){ var css = document.createElement('style'); css.id = 'mh3d-css';
      css.textContent = '@keyframes mh3dDo{from{box-shadow:0 0 0 0 rgba(220,38,38,0);filter:brightness(1)}to{box-shadow:0 0 10px 4px rgba(220,38,38,.8);filter:brightness(1.1)}}@keyframes mh3dNhay{from{box-shadow:0 0 0 0 rgba(237,115,33,.0);filter:brightness(1)}to{box-shadow:0 0 9px 3px rgba(237,115,33,.75);filter:brightness(1.12)}}'; document.head.appendChild(css); }
    var song = true, trongMan = true, io = window.IntersectionObserver ? new IntersectionObserver(function(e){ trongMan = e[e.length - 1].isIntersecting; }) : null; if (io) io.observe(khung);
    function coDang(){ if (S.che === 'mep'){ for (var b2 = 0; b2 < B.length; b2++){ var o2 = B[b2]; if (an(o2) || o2.b.ham) continue; for (var j = 1; j <= o2.n; j++){ var c2 = mepCua(o2, j); if (c2 && c2[0] === 3) return true; } } return false; }
      if (S.che !== 'tho') return false; for (var a = 0; a < B.length; a++){ var o = B[a]; if (an(o)) continue; for (var i = o.iS; i <= o.iN; i++) if (o.st[i] === 1 && treTang(o, i)) return true; } return false; }
    (function nhip(){ if (!song) return; if (trongMan && !document.hidden && !S.ban && coDang()){ S.pha = (Date.now() % 1100) / 1100; ve(true); } setTimeout(nhip, 85); })();

    /* thao tác. Chế độ gọn (trong Trang chủ): kéo ngang để xoay, vuốt dọc vẫn cuộn trang. Chế độ tự do (toàn màn hình): 1 ngón xoay · 2 ngón phóng to + kéo */
    var con = {}, kc0 = 0, tb0 = null, di = 0;
    function tb(){ var k = Object.keys(con), x = 0, y = 0; k.forEach(function(i){ x += con[i].x; y += con[i].y; }); return [x / k.length, y / k.length]; }
    function kc(){ var k = Object.keys(con); return Math.hypot(con[k[0]].x - con[k[1]].x, con[k[0]].y - con[k[1]].y); }
    cv.addEventListener('pointerdown', function(e){ try { cv.setPointerCapture(e.pointerId); } catch(_){} con[e.pointerId] = {x:e.clientX, y:e.clientY}; di = 0; if (Object.keys(con).length === 2){ kc0 = kc(); tb0 = tb(); } });
    cv.addEventListener('pointermove', function(e){ var c = con[e.pointerId]; if (!c) return; var dx = e.clientX - c.x, dy = e.clientY - c.y; c.x = e.clientX; c.y = e.clientY; di += Math.abs(dx) + Math.abs(dy);
      var n = Object.keys(con).length;
      if (n === 1){ S.yaw -= dx * 0.008; if (S.tuDo || e.pointerType === 'mouse') S.pitch = Math.max(0.08, Math.min(1.45, S.pitch + dy * 0.006)); }
      else if (n === 2){ var k = kc(), t = tb(); if (kc0) S.xa = Math.max(300, Math.min(6000, S.xa * kc0 / k)); kc0 = k;
        if (tb0){ var f = (S.xaT || S.xa) / cv.clientHeight * 0.65, mx = (t[0] - tb0[0]) * f, my = (t[1] - tb0[1]) * f;
          S.tam[0] -= mx * Math.cos(S.yaw); S.tam[1] -= mx * Math.sin(S.yaw); S.tam[2] = Math.max(0, Math.min(700, S.tam[2] + my)); } tb0 = t; }
      yeuCau(); });
    function tha(e){ var c = con[e.pointerId]; delete con[e.pointerId]; kc0 = 0; tb0 = null; if (c && di < 8 && e.type === 'pointerup') chon(e); }
    cv.addEventListener('pointerup', tha); cv.addEventListener('pointercancel', tha);
    cv.addEventListener('wheel', function(e){ if (!S.tuDo && !e.ctrlKey) return; e.preventDefault(); S.xa = Math.max(300, Math.min(6000, S.xa * (e.deltaY > 0 ? 1.1 : 0.9))); yeuCau(); }, {passive:false});

    function chon(e){                                              // tia từ mắt qua điểm chạm → hộp tầng bị cắt gần mắt nhất
      var r = cv.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1, ny = 1 - (e.clientY - r.top) / r.height * 2, tn = Math.tan(0.3);
      var f = [S.tam[0] - S.mat[0], S.tam[1] - S.mat[1], S.tam[2] - S.mat[2]], l = Math.hypot(f[0], f[1], f[2]); f = [f[0]/l, f[1]/l, f[2]/l];
      var rt = [Math.cos(S.yaw), Math.sin(S.yaw), 0], up = [rt[1]*f[2] - rt[2]*f[1], rt[2]*f[0] - rt[0]*f[2], rt[0]*f[1] - rt[1]*f[0]];
      var ax = nx * tn * r.width / r.height, ay = ny * tn, d = [f[0] + rt[0]*ax + up[0]*ay, f[1] + rt[1]*ax + up[1]*ay, f[2] + rt[2]*ax + up[2]*ay], tot = null, gan = 1e9;
      B.forEach(function(o){ if (an(o)) return; for (var i = o.i0; i <= o.iN; i++){ var t0 = catHop(S.mat, d, o.pt[i].hop);
        if (t0 >= 0 && t0 < gan){ gan = t0; tot = {block:o.id, soTang:o.n, mep:i <= o.n ? mepCua(o, i) : null, ten:o.b.ten || '', ham:!!o.b.ham, chuaDao:!!o.chuaDao, mong:o.b.ham && TT && TT.tho && TT.tho[o.id] ? TT.tho[o.id].Mong || null : null, pk:o.b.pk, tang:tenTang(o.b, i), caoDo:soCD(o.z[i]), muc:o.st[i], tho:duLieu(o, i), ht:S.che === 'ht' && i <= o.n ? ttHT(o, i) : null, nhom:S.nhom}; } } });
      if (tc.khiChon) tc.khiChon(tot);
    }
    var ro = window.ResizeObserver ? new ResizeObserver(yeuCau) : null; if (ro) ro.observe(khung); else window.addEventListener('resize', yeuCau);
    S.ban = false; yeuCau();
    return {
      che: function(c, nhom){ S.che = c; S.nhom = nhom || null; yeuCau(); },
      khoi: function(ids){ S.khoi = ids && ids.length ? [].concat(ids) : null; var bk = baoKhoi(), zc = S.tam0[2], xa = S.xa0;
        if (S.khoi){ var zm = 0; B.forEach(function(o){ if (!an(o)) zm = Math.max(zm, o.z[o.n]); }); zc = zm / 2; xa = Math.max(1500, (bk[2] - bk[0]) * 1.75); }
        S.tam = [(bk[0] + bk[2]) / 2, (bk[1] + bk[3]) / 2, zc]; S.xa = xa; yeuCau(); },
      datTT: function(t){ TT = t; tinhTT(); yeuCau(); },
      datMEP: function(m){ MEPTT = m || {}; yeuCau(); },          // {<block>:{<tầng>:[mã 1 ME đang giữ · 2 đã trả đủ · 3 CHẬM · 4 xong mốc 1 · 5 xây xong chờ giao, số ngày chậm]}}
      hien: function(o){ ['truc', 'tang', 'ngay', 'haTang'].forEach(function(k){ if (o && o[k] != null) S[k] = !!o[k]; }); yeuCau(); },
      denNgay: function(d){ S.den = d || null; tinhTT(); yeuCau(); },
      tuDo: function(b){ S.tuDo = !!b; cv.style.touchAction = b ? 'none' : 'pan-y'; yeuCau(); },
      mien: function(){ var a = '9', b = ''; B.forEach(function(o){ for (var i = o.iS; i <= o.iN; i++){ var d = duLieu(o, i); [d[1], d[2]].forEach(function(x){ if (x){ if (x < a) a = x; if (x > b) b = x; } }); } }); return a === '9' ? null : {tu:a, den:b, homNay:HOM}; },
      thongKe: function(){ return B.map(function(o){ var r = {id:o.id, ten:o.b.ten || '', pk:o.b.pk, phu:!!o.b.khongNhan, tong:0, xong:0, dang:0, kh:0}, i; for (i = o.iS; i <= o.iN; i++){ r.tong++; if (o.st[i] === 2) r.xong++; else if (o.st[i] === 1) r.dang++; else if (o.st[i] === 3) r.kh++; } return r; }); },   // số sàn theo trạng thái (theo ngày đang kéo)
      goc: function(yaw, pitch, xa){ S.yaw = yaw; S.pitch = pitch; if (xa) S.xa = xa; yeuCau(); },
      veLai: yeuCau,
      huy: function(){ song = false; if (io) io.disconnect(); if (ro) ro.disconnect(); khung.innerHTML = ''; }
    };
  }
  G.MH3D = {mo: mo, MAU: MAU};
})(window);
