'use strict';
const path = require('path');
const { readFile, writeFile: write } = require('./fs');
const lazy = () => import('./lazy');

function main(argv) {
  const out = path.join(argv[0], 'x');
  return write(out, readFile(out));
}

const util = {
  run(x) { return main([x]); },
  name: 'util',
};

module.exports = { main, util, version: '1.0' };
module.exports.extra = main;
