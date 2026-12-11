// Extends app.json. Registers the Google OAuth redirect scheme (needed only for "Sign in with Google" backup).
// Set GOOGLE_IOS_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID) in your build environment / .env — see README.
module.exports = ({ config }) => {
  const clientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || process.env.GOOGLE_IOS_CLIENT_ID || '').trim();
  const valid = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(clientId);
  const scheme = valid ? `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/i, '')}` : null;
  const ios = { ...(config.ios || {}) };
  const infoPlist = { ...(ios.infoPlist || {}) };
  if (scheme) infoPlist.CFBundleURLTypes = [{ CFBundleURLSchemes: [scheme] }];
  return { ...config, ios: { ...ios, infoPlist }, extra: { ...(config.extra || {}), googleSignInConfigured: !!scheme } };
};
