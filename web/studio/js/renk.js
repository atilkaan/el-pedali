// What is drawn on a canvas can not read the stylesheet: the one accent colour and the title typeface of the chosen look
const sade = () => document.documentElement.dataset.tema === 'sade';
export const acc = (a = '') => (sade() ? '#ff8a3d' : '#fbe955') + a, face = () => sade() ? 'EPI,"IBM Plex Sans",sans-serif' : 'EPI,"Newsreader",Impact,sans-serif';
