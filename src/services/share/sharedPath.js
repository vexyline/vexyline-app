/** Round 87: is this web address a shared link (/shared/<token>)? Pure — tested. */
export const isSharedPath = (p) => /^\/shared\/[A-Za-z0-9]{6,64}(\?|$)/.test(String(p || ''));
