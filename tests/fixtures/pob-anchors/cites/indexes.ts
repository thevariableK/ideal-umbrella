// A fixture of tests/static/pobAnchors.test.ts (AC-W173): each way a test may index a PoB file by a literal line.
// A comment may say Modules/Sample.lua:12: comments are not code.
declare function lines(file: string, from: number, to?: number): string;
declare function pin(file: string): string[];
declare const text: string;
export const cite = 'Modules/Sample.lua:12';
export const call = lines('Modules/Sample.lua', 11, 13);
export const index = pin('Data/Tree.lua')[6];
export const slice = text.slice(1200, 1210);
export const ref = { ref: 'Modules/Sample.lua:3' };
export const anchored = 'pob:Modules/Sample.lua#calcs.helper';
