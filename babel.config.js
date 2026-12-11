// babel-preset-expo automatically adds the react-native-worklets plugin that
// Reanimated 4 needs, so it must NOT be listed again here.
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
