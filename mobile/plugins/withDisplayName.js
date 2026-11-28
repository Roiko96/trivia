// שם התצוגה של האפליקציה באנדרואיד בעברית, בזמן ששם הפרויקט הפנימי נשאר באנגלית
// (שם פנימי באנגלית מונע בעיות בכלי הבנייה). ב-iOS זה נעשה דרך CFBundleDisplayName ב-app.json.
const { AndroidConfig, withStringsXml } = require('expo/config-plugins');

module.exports = function withDisplayName(config, props) {
  const name = props && props.name;
  if (!name) return config;
  return withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: 'app_name' }, _: name }], c.modResults);
    return c;
  });
};
