import {continueRender, delayRender, staticFile} from 'remotion';
export const anakotmai = 'Anakotmai';
const faces: [string, string][] = [
  ['Anakotmai-Light.ttf', '300 400'],
  ['Anakotmai-Medium.ttf', '500 600'],
  ['Anakotmai-Bold.ttf', '700 900'],
];
if (typeof document !== 'undefined') {
  const handle = delayRender('Loading Anakotmai');
  Promise.all(
    faces.map(([file, weight]) => {
      const face = new FontFace(anakotmai, `url(${staticFile(`fonts/${file}`)}) format('truetype')`, {weight});
      document.fonts.add(face);
      return face.load();
    }),
  ).then(() => continueRender(handle));
}
