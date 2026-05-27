const crypto = require('crypto');

class Aes256Gcm {
  constructor(keyHex = process.env.SESSION_ENCRYPTION_KEY) {
    if (!/^[a-fA-F0-9]{64}$/.test(keyHex || '')) {
      throw new Error('Aes256Gcm requires a 64-character hex key.');
    }
    this.key = Buffer.from(keyHex, 'hex');
  }

  encryptString(value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(String(value), 'utf8'),
      cipher.final(),
    ]);

    return {
      __shadowsecEncrypted: true,
      alg: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      data: encrypted.toString('base64'),
    };
  }

  decryptString(payload) {
    if (!payload?.__shadowsecEncrypted || payload.alg !== 'aes-256-gcm') {
      return payload;
    }

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));

    return Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  encryptJson(value) {
    return this.encryptString(JSON.stringify(value || {}));
  }

  decryptJson(payload) {
    return JSON.parse(this.decryptString(payload));
  }
}

module.exports = { Aes256Gcm };
