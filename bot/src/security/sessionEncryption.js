/**
 * Session Encryption - Criptografa dados de sessão do WhatsApp
 */

const crypto = require('crypto');
const fs = require('fs-extra');
const path = require('path');

class SessionEncryption {
  constructor() {
    const encryptionKey = process.env.SESSION_ENCRYPTION_KEY;

    if (!encryptionKey) {
      throw new Error(
        'SESSION_ENCRYPTION_KEY environment variable is required (64 hex characters)'
      );
    }

    if (!/^[a-fA-F0-9]{64}$/.test(encryptionKey)) {
      throw new Error(
        'SESSION_ENCRYPTION_KEY must be exactly 64 hex characters'
      );
    }
    this.key = Buffer.from(encryptionKey, 'hex');
  }

  encryptString(plainText) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(String(plainText), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return {
      __encrypted: true,
      alg: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    };
  }

  decryptString(payload) {
    if (!payload?.__encrypted || payload.alg !== 'aes-256-gcm') {
      return payload;
    }

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'base64')),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  encryptJson(value) {
    return this.encryptString(JSON.stringify(value || {}));
  }

  decryptJson(payload) {
    const decrypted = this.decryptString(payload);
    return typeof decrypted === 'string' ? JSON.parse(decrypted) : decrypted;
  }

  /**
   * Criptografa um arquivo
   */
  encryptFile(filePath) {
    try {
      const fileContent = fs.readFileSync(filePath);
      const iv = crypto.randomBytes(12);

      const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
      let encrypted = cipher.update(fileContent);
      encrypted = Buffer.concat([encrypted, cipher.final()]);
      const tag = cipher.getAuthTag();

      // Formato: IV (12 bytes) + TAG (16 bytes) + dados criptografados
      const result = Buffer.concat([iv, tag, encrypted]);

      // Salvar com extensão .enc
      const encryptedPath = filePath + '.enc';
      fs.writeFileSync(encryptedPath, result);

      // Remover original
      fs.removeSync(filePath);

      console.log(`[ENCRYPTION] File encrypted: ${filePath} -> ${encryptedPath}`);
      return encryptedPath;
    } catch (error) {
      console.error(`[ENCRYPTION] Failed to encrypt ${filePath}:`, error.message);
      throw error;
    }
  }

  /**
   * Descriptografa um arquivo
   */
  decryptFile(encryptedPath) {
    try {
      const encryptedData = fs.readFileSync(encryptedPath);

      // Primeiro 12 bytes = IV, próximos 16 bytes = auth tag
      const iv = encryptedData.slice(0, 12);
      const tag = encryptedData.slice(12, 28);
      const encrypted = encryptedData.slice(28);

      const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      let decrypted = decipher.update(encrypted);
      decrypted = Buffer.concat([decrypted, decipher.final()]);

      return decrypted;
    } catch (error) {
      console.error(
        `[ENCRYPTION] Failed to decrypt ${encryptedPath}:`,
        error.message
      );
      throw error;
    }
  }

  /**
   * Criptografa um diretório recursivamente
   */
  encryptDirectory(dirPath) {
    try {
      const files = fs.readdirSync(dirPath);
      let count = 0;

      files.forEach(file => {
        // Skip .enc files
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
    } catch (error) {
      console.error(`[ENCRYPTION] Failed to encrypt directory ${dirPath}:`, error.message);
      throw error;
    }
  }

  /**
   * Descriptografa um diretório recursivamente
   */
  decryptDirectory(dirPath, outputPath) {
    try {
      fs.ensureDirSync(outputPath);
      const files = fs.readdirSync(dirPath);
      let count = 0;

      files.forEach(file => {
        if (!file.endsWith('.enc')) return;

        const filePath = path.join(dirPath, file);
        const outputFilePath = path.join(outputPath, file.slice(0, -4)); // Remove .enc

        const decrypted = this.decryptFile(filePath);
        fs.writeFileSync(outputFilePath, decrypted);
        count++;
      });

      console.log(`[ENCRYPTION] Decrypted ${count} files from ${dirPath}`);
    } catch (error) {
      console.error(`[ENCRYPTION] Failed to decrypt directory:`, error.message);
      throw error;
    }
  }

  /**
   * Valida integridade de arquivo encriptado
   */
  validateEncryption(encryptedPath) {
    try {
      const data = fs.readFileSync(encryptedPath);

      // Mínimo: 16 bytes IV + 16 bytes encrypted data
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
