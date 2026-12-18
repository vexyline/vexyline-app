/**
 * WEB: a package that only exists on phones (round 64). Importing it works; using it does nothing
 * (calls return a harmless "nothing", promises are not faked). The screens that need it are not
 * offered on the web — src/platform/capabilities.js says which.
 */
/* eslint-disable no-undef */
const nothing = new Proxy(function nothing() {}, {
  get(_t, key) {
    if (key === 'then') return undefined;                 // never looks like a promise
    if (key === '__esModule') return true;
    if (key === Symbol.toPrimitive) return () => '';
    if (key === 'available' || key === 'isAvailable') return false;
    return nothing;
  },
  apply() { return nothing; },
  construct() { return nothing; },
});
module.exports = nothing;
