const express = require('./express');
const whatsapp = require('./whatsapp');
const frontend = require('./frontend');

module.exports = {
  ...express,
  ...whatsapp,
  ...frontend,
};
