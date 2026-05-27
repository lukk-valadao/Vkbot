const { createShadowSec, mergePolicy } = require('../core/config/createShadowSec');
const envValidation = require('./envValidation');

module.exports = {
  createShadowSec,
  mergePolicy,
  ...envValidation,
};
