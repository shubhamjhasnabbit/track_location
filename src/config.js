// The app name lives here (and in index.html's <title>), so it is easy to change.
export const APP_NAME = 'FamCircle';
export const KINDS = { family: 'Family', friends: 'Friends' };
export const HISTORY_DAYS = 7;

// Decorations appear by themselves from 15 December to 2 January.
const today = new Date();
export const isChristmas = (today.getMonth() === 11 && today.getDate() >= 15) || (today.getMonth() === 0 && today.getDate() <= 2);
