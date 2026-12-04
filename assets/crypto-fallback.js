/**
 * Pure-JS PBKDF2-HMAC-SHA256 + AES-256-GCM fallback for file:// contexts
 * where window.crypto.subtle may be unavailable.
 */
(function (global) {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256(msg) {
    const ml = msg.length;
    const bitLenHi = Math.floor((ml * 8) / 0x100000000);
    const bitLenLo = (ml * 8) >>> 0;
    const padLen = ((ml + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[ml] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitLenHi, false);
    dv.setUint32(padLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let i = 0; i < padLen; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => odv.setUint32(idx * 4, val, false));
    return out;
  }

  function hmacSha256(key, data) {
    let k = key;
    if (k.length > 64) k = sha256(k);
    const ipad = new Uint8Array(64 + data.length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    ipad.set(data, 64);
    opad.set(sha256(ipad), 64);
    return sha256(opad);
  }

  function pbkdf2Sha256(passwordBytes, saltBytes, iterations, dkLen) {
    const dk = new Uint8Array(dkLen);
    const blockCount = Math.ceil(dkLen / 32);
    for (let b = 1; b <= blockCount; b++) {
      const saltBlock = new Uint8Array(saltBytes.length + 4);
      saltBlock.set(saltBytes);
      new DataView(saltBlock.buffer).setUint32(saltBytes.length, b, false);
      let u = hmacSha256(passwordBytes, saltBlock);
      const t = new Uint8Array(u);
      for (let i = 1; i < iterations; i++) {
        u = hmacSha256(passwordBytes, u);
        for (let j = 0; j < 32; j++) t[j] ^= u[j];
      }
      const offset = (b - 1) * 32;
      dk.set(t.subarray(0, Math.min(32, dkLen - offset)), offset);
    }
    return dk;
  }

  // AES-256 block cipher (ECB single block encryption)
  const SBOX = new Uint8Array([
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
  ]);
  const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

  function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }

  function expandKey256(key) {
    const rk = new Uint8Array(240);
    rk.set(key);
    let i = 32, rconIdx = 0;
    while (i < 240) {
      let t0 = rk[i - 4], t1 = rk[i - 3], t2 = rk[i - 2], t3 = rk[i - 1];
      if (i % 32 === 0) {
        const tmp = SBOX[t0];
        t0 = SBOX[t1] ^ RCON[rconIdx++];
        t1 = SBOX[t2];
        t2 = SBOX[t3];
        t3 = tmp;
      } else if (i % 32 === 16) {
        t0 = SBOX[t0]; t1 = SBOX[t1]; t2 = SBOX[t2]; t3 = SBOX[t3];
      }
      rk[i] = rk[i - 32] ^ t0;
      rk[i + 1] = rk[i - 31] ^ t1;
      rk[i + 2] = rk[i - 30] ^ t2;
      rk[i + 3] = rk[i - 29] ^ t3;
      i += 4;
    }
    return rk;
  }

  function aes256EncryptBlock(input, rk) {
    const s = new Uint8Array(input);
    for (let i = 0; i < 16; i++) s[i] ^= rk[i];
    for (let round = 1; round <= 14; round++) {
      for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
      // ShiftRows
      let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
      t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
      t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
      if (round < 14) {
        for (let c = 0; c < 4; c++) {
          const j = c * 4;
          const a0 = s[j], a1 = s[j + 1], a2 = s[j + 2], a3 = s[j + 3];
          const xr = a0 ^ a1 ^ a2 ^ a3;
          s[j] ^= xr ^ xtime(a0 ^ a1);
          s[j + 1] ^= xr ^ xtime(a1 ^ a2);
          s[j + 2] ^= xr ^ xtime(a2 ^ a3);
          s[j + 3] ^= xr ^ xtime(a3 ^ a0);
        }
      }
      const off = round * 16;
      for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
    }
    return s;
  }

  function gfMul(x, y) {
    const z = new Uint8Array(16);
    const v = new Uint8Array(y);
    for (let i = 0; i < 16; i++) {
      for (let bit = 7; bit >= 0; bit--) {
        if ((x[i] >> bit) & 1) {
          for (let k = 0; k < 16; k++) z[k] ^= v[k];
        }
        const lsb = v[15] & 1;
        for (let k = 15; k > 0; k--) v[k] = (v[k] >>> 1) | ((v[k - 1] & 1) << 7);
        v[0] >>>= 1;
        if (lsb) v[0] ^= 0xe1;
      }
    }
    return z;
  }

  function ghash(h, ct) {
    const y = new Uint8Array(16);
    const blocks = Math.ceil(ct.length / 16);
    for (let b = 0; b < blocks; b++) {
      const blk = new Uint8Array(16);
      blk.set(ct.subarray(b * 16, Math.min((b + 1) * 16, ct.length)));
      for (let i = 0; i < 16; i++) y[i] ^= blk[i];
      y.set(gfMul(y, h));
    }
    // Length block (AAD len = 0, CT len in bits)
    const lenBlk = new Uint8Array(16);
    const dv = new DataView(lenBlk.buffer);
    const bitLen = ct.length * 8;
    dv.setUint32(8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(12, bitLen >>> 0, false);
    for (let i = 0; i < 16; i++) y[i] ^= lenBlk[i];
    return gfMul(y, h);
  }

  function aes256GcmDecrypt(key, iv, ctWithTag) {
    if (ctWithTag.length < 16) throw new Error("Invalid ciphertext");
    const ct = ctWithTag.subarray(0, ctWithTag.length - 16);
    const tag = ctWithTag.subarray(ctWithTag.length - 16);
    const rk = expandKey256(key);
    const h = aes256EncryptBlock(new Uint8Array(16), rk);

    // J0 for 12-byte IV: iv || 0x00000001
    const j0 = new Uint8Array(16);
    j0.set(iv);
    j0[15] = 1;

    // Verify tag
    const s = ghash(h, ct);
    const ej0 = aes256EncryptBlock(j0, rk);
    let diff = 0;
    for (let i = 0; i < 16; i++) diff |= (s[i] ^ ej0[i] ^ tag[i]);
    if (diff !== 0) throw new Error("Authentication tag mismatch");

    // GCTR decrypt
    const pt = new Uint8Array(ct.length);
    const ctr = new Uint8Array(j0);
    const dv = new DataView(ctr.buffer);
    for (let off = 0; off < ct.length; off += 16) {
      dv.setUint32(12, (dv.getUint32(12, false) + 1) >>> 0, false);
      const ks = aes256EncryptBlock(ctr, rk);
      const len = Math.min(16, ct.length - off);
      for (let i = 0; i < len; i++) pt[off + i] = ct[off + i] ^ ks[i];
    }
    return pt;
  }

  global.VaultCryptoFallback = {
    decrypt(passkey, saltBytes, iterations, ivBytes, cipherBytes) {
      const pwBytes = new TextEncoder().encode(passkey);
      const key = pbkdf2Sha256(pwBytes, saltBytes, iterations, 32);
      return aes256GcmDecrypt(key, ivBytes, cipherBytes);
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
