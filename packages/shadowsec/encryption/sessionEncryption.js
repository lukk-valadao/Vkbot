const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Aes256Gcm } = require('../core/encryption/aes256gcm');

class SessionEncryption extends Aes256Gcm {
  constructor(options = {}) {
    const keyHex = options.keyHex || process.env.SESSION_ENCRYPTION_KEY;

    if (!keyHex) {
      throw new Error(
        'SESSION_ENCRYPTION_KEY environment variable is required (64 hex characters)'
      );
    }

    if (!/^[a-fA-F0-9]{64}$/.test(keyHex)) {
      throw new Error(
        'SESSION_ENCRYPTION_KEY must be exactly 64 hex characters'
      );
    }

    super(keyHex);
  }

  encryptString(plainText) {
    const payload = super.encryptString(plainText);
    delete payload.__shadowsecEncrypted;
    return {
      __encrypted: true,
      ...payload,
    };
  }

  decryptString(payload) {
    if (!payload?.__encrypted || payload.alg !== 'aes-256-gcm') {
      return payload;
    }

    return super.decryptString({
      __shadowsecEncrypted: true,
      alg: payload.alg,
      iv: payload.iv,
      tag: payload.tag,
      data: payload.data,
    });
  }

  decryptJson(payload) {
    const decrypted = this.decryptString(payload);
    return typeof decrypted === 'string' ? JSON.parse(decrypted) : decrypted;
  }

  encryptFile(filePath) {
    const fileContent = fs.readFileSync(filePath);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    let encrypted = cipher.update(fileContent);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    const tag = cipher.getAuthTag();
    const result = Buffer.concat([iv, tag, encrypted]);
    const encryptedPath = `${filePath}.enc`;

    fs.writeFileSync(encryptedPath, result);
    fs.rmSync(filePath);

    console.log(`[ENCRYPTION] File encrypted: ${filePath} -> ${encryptedPath}`);
    return encryptedPath;
  }

  decryptFile(encryptedPath) {
    const encryptedData = fs.readFileSync(encryptedPath);
    const iv = encryptedData.slice(0, 12);
    const tag = encryptedData.slice(12, 28);
    const encrypted = encryptedData.slice(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);

    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  encryptDirectory(dirPath) {
    const files = fs.readdirSync(dirPath);
    let count = 0;

    files.forEach(file => {
      if (file.endsWith('.enc')) return;

      const filePath = path.join(dirPath, file);
      const stat = fs.statSync(filePath);

      if (stat.isDirectory()) {
        this.encryptDirectory(filePath);
      } else {
        this.encryptFile(filePath);
        count++;
      }
    });

    console.log(`[ENCRYPTION] Encrypted ${count} files in ${dirPath}`);
  }

  decryptDirectory(dirPath, outputPath) {
    fs.mkdirSync(outputPath, { recursive: true });
    const files = fs.readdirSync(dirPath);
    let count = 0;

    files.forEach(file => {
      if (!file.endsWith('.enc')) return;

      const filePath = path.join(dirPath, file);
      const outputFilePath = path.join(outputPath, file.slice(0, -4));
      fs.writeFileSync(outputFilePath, this.decryptFile(filePath));
      count++;
    });

    console.log(`[ENCRYPTION] Decrypted ${count} files from ${dirPath}`);
  }

  validateEncryption(encryptedPath) {
    try {
      const data = fs.readFileSync(encryptedPath);

      if (data.length < 32) {
        return { valid: false, reason: 'File too small' };
      }

      return { valid: true };
    } catch (error) {
      return { valid: false, reason: error.message };
    }
  }
}

module.exports = { SessionEncryption };
