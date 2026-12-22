// Dark enough for white letters on top.
const COLORS = ['#b3202c', '#1f6f4a', '#0b63a5', '#7a3fa0', '#a04a00', '#00707a', '#b0246e', '#4b5563'];

// Each person in a group gets their own colour, by the order they joined.
export const colorFor = (index) => COLORS[index % COLORS.length];
export const initialOf = (name) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase();
